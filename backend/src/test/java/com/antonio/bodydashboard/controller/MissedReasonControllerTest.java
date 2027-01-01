package com.antonio.bodydashboard.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.MissedReasonRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.WorkoutService;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MissedReasonControllerTest {
    // A Monday, a gym day in the default schedule, long past and without a workout record.
    private static final String MONDAY = "2020-03-02";
    private static final String WEDNESDAY = "2020-03-04";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private MissedReasonRepository reasonRepository;

    @Autowired
    private WorkoutRepository workoutRepository;

    @Autowired
    private WorkoutService workoutService;

    @BeforeEach
    @AfterEach
    void clear() {
        reasonRepository.deleteAll();
        workoutRepository.deleteAll();
    }

    @Test
    void savesChangesAndClearsTheReasonOfADayWithoutARecord() throws Exception {
        for (String reason : List.of("SLEPT_LATE", "NO_TIME", "NO_TIME")) {
            save(MONDAY, '"' + reason + '"')
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.reason").value(reason));
            day(MONDAY).andExpect(jsonPath("$[0].missedReason").value(reason));
        }
        assertThat(reasonRepository.count()).isEqualTo(1);
        // A reason is not a workout record.
        assertThat(workoutRepository.count()).isZero();

        save(MONDAY, "null").andExpect(status().isOk());
        day(MONDAY)
                .andExpect(jsonPath("$[0].status").value("MISSED"))
                .andExpect(jsonPath("$[0].missedReason").value(nullValue()));
    }

    @ParameterizedTest
    @CsvSource({WEDNESDAY + ",\"NO_TIME\"", "2199-01-07,\"NO_TIME\"", MONDAY + ",\"TIRED\""})
    void refusesADayThatWasNotMissedAndAnUnknownReason(String date, String reason) throws Exception {
        save(date, '"' + reason.replace("\"", "") + '"').andExpect(status().isBadRequest());
        assertThat(reasonRepository.count()).isZero();
    }

    @Test
    void forgetsTheReasonOnceTheWorkoutIsDone() throws Exception {
        save(MONDAY, "\"LOW_ENERGY\"").andExpect(status().isOk());
        Long id = workoutService
                .create(new WorkoutRequest(
                        LocalDate.parse(MONDAY), "UPPER_A", WorkoutStatus.MISSED, "Travelling", List.of(), null))
                .id();
        day(MONDAY).andExpect(jsonPath("$[0].missedReason").value("LOW_ENERGY"));

        workoutService.updateStatus(id, WorkoutStatus.COMPLETED);
        workoutService.updateStatus(id, WorkoutStatus.MISSED);

        day(MONDAY)
                .andExpect(jsonPath("$[0].status").value("MISSED"))
                .andExpect(jsonPath("$[0].missedReason").value(nullValue()));
    }

    private ResultActions save(String date, String reason) throws Exception {
        return mockMvc.perform(put("/api/missed-reasons/" + date)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":" + reason + "}"));
    }

    private ResultActions day(String date) throws Exception {
        return mockMvc.perform(get("/api/days?from=" + date + "&to=" + date)).andExpect(status().isOk());
    }
}
