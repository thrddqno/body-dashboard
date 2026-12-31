package com.antonio.bodydashboard.controller;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.HabitTargetsRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HabitControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private HabitTargetsRepository targetsRepository;

    @Autowired
    private DailyLogRepository dailyLogRepository;

    @Autowired
    private WorkoutRepository workoutRepository;

    @BeforeEach
    @AfterEach
    void clear() {
        targetsRepository.deleteAll();
        dailyLogRepository.deleteAll();
        workoutRepository.deleteAll();
    }

    @Test
    void savesReplacesAndListsTargetsByStartDate() throws Exception {
        save("2026-08-30", "{\"MONDAY\":{\"bedtime\":\"23:00\",\"wakeTime\":\"06:30\"}}", "8000")
                .andExpect(status().isOk());
        save("2026-09-07", "{}", "9000").andExpect(status().isOk());
        save("2026-08-30", "{\"SUNDAY\":{\"bedtime\":\"00:30\",\"wakeTime\":\"08:00\"}}", "null")
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/habits/targets"))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].startsOn").value("2026-08-30"))
                .andExpect(jsonPath("$[0].sleep.MONDAY").doesNotExist())
                .andExpect(jsonPath("$[0].sleep.SUNDAY.bedtime").value("00:30:00"))
                .andExpect(jsonPath("$[0].dailySteps").isEmpty())
                .andExpect(jsonPath("$[1].dailySteps").value(9000));
    }

    @Test
    void aPastStartFillsOnlyDaysWithoutTargets() throws Exception {
        save("2026-08-10", "{}", "8000").andExpect(status().isOk());
        save("2026-08-01", "{}", "7000").andExpect(status().isOk());
        for (String taken : new String[] {"2026-08-10", "2026-08-20", "2026-08-29"}) {
            save(taken, "{}", "100")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(containsString("already has targets")));
        }
        save("2026-08-30", "{}", "100").andExpect(status().isOk());
    }

    @Test
    void refusesHalfOrImpossibleTargets() throws Exception {
        for (String sleep : new String[] {
            "{\"MONDAY\":{\"bedtime\":\"23:00\"}}",
            "{\"MONDAY\":null}",
            "{\"MONDAY\":{\"bedtime\":\"07:00\",\"wakeTime\":\"07:00:20\"}}",
            "{\"SOMEDAY\":{\"bedtime\":\"23:00\",\"wakeTime\":\"07:00\"}}",
            "null"
        }) {
            save("2026-08-30", sleep, "8000").andExpect(status().isBadRequest());
        }
        save("2026-08-30", "{}", "0").andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/habits/targets"))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void returnsHabitsWithTheirEvidence() throws Exception {
        save("2026-08-01", "{\"SUNDAY\":{\"bedtime\":\"23:00\",\"wakeTime\":\"06:30\"}}", "8000");
        for (int day = 24; day <= 29; day++) {
            log(LocalDate.of(2026, 8, day), "{\"steps\":5000}");
        }
        log(
                LocalDate.of(2026, 8, 30),
                "{\"sleepStart\":\"2026-08-30T01:15\",\"steps\":3000,\"lateReason\":\"CODING\"}");

        mockMvc.perform(get("/api/habits"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.habits.length()").value(5))
                .andExpect(jsonPath("$.habits[0].type").value("LATE_BEDTIME"))
                .andExpect(jsonPath("$.habits[0].status").value("NOT_ENOUGH_DATA"))
                .andExpect(jsonPath("$.habits[0].current.days[0].targetBedtime").value("2026-08-29T23:00:00"))
                .andExpect(jsonPath("$.habits[0].current.days[0].minutesOff").value(135))
                .andExpect(jsonPath("$.habits[0].current.days[0].lateReason").value("CODING"))
                .andExpect(jsonPath("$.habits[0].current.days[0].steps").doesNotExist())
                .andExpect(jsonPath("$.habits[3].status").value("ACTIVE"))
                .andExpect(jsonPath("$.habits[3].trend").value("UNKNOWN"))
                .andExpect(jsonPath("$.habits[3].current.daysWithData").value(6))
                .andExpect(jsonPath("$.habits[3].current.days[0].targetSteps").value(8000));
        mockMvc.perform(get("/api/habits").param("date", "2026-08-31")).andExpect(status().isBadRequest());
    }

    private ResultActions save(String startsOn, String sleep, String steps) throws Exception {
        return mockMvc.perform(put("/api/habits/targets/" + startsOn)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sleep\":" + sleep + ",\"dailySteps\":" + steps + "}"));
    }

    private void log(LocalDate date, String body) throws Exception {
        mockMvc.perform(put("/api/daily-logs/" + date)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());
    }

    @TestConfiguration
    static class FixedClockConfig {

        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(Instant.parse("2026-08-30T12:00:00Z"), ZoneOffset.UTC);
        }
    }
}
