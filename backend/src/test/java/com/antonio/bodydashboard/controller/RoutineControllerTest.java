package com.antonio.bodydashboard.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.service.RoutineService;
import com.antonio.bodydashboard.service.TrainingPlanService;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class RoutineControllerTest {
    static final String UPPER_A = "00000000-0000-4000-8000-000000000001";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TrainingPlanService plans;

    @Autowired
    private RoutineService routines;

    @Test
    void migrationKeepsTheRoutinesAndTheWeek() throws Exception {
        mockMvc.perform(get("/api/routines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5))
                .andExpect(
                        jsonPath("$[?(@.name == 'UPPER_A')].exercises.length()").value(7));
        mockMvc.perform(get("/api/schedule"))
                .andExpect(jsonPath("$.MONDAY").value(UPPER_A))
                .andExpect(jsonPath("$.WEDNESDAY").isEmpty());
    }

    @Test
    void savingTwiceWithOneIdKeepsOneRoutine() throws Exception {
        UUID id = UUID.randomUUID();
        String body = """
                {"name":" Push day ","exercises":[{"name":"Bench Press","sets":3,"reps":"8-12","rest":"2 min"}]}""";
        saveRoutine(id, body).andExpect(status().isOk());
        saveRoutine(id, body)
                .andExpect(jsonPath("$.name").value("Push day"))
                .andExpect(jsonPath("$.title").value("Push day"))
                .andExpect(jsonPath("$.exercises[0].rest").value("2 min"));
        assertThat(routines.getAll()).hasSize(6);
    }

    @Test
    void editingKeepsGuidanceAndRenamingChangesTheTitle() throws Exception {
        saveRoutine(UUID.fromString(UPPER_A), "{\"name\":\"UPPER_A\",\"exercises\":[]}")
                .andExpect(jsonPath("$.title").value("Upper A"))
                .andExpect(jsonPath("$.guardrails.length()").value(2));
        saveRoutine(UUID.fromString(UPPER_A), "{\"name\":\"Heavy upper\",\"exercises\":[]}")
                .andExpect(jsonPath("$.title").value("Heavy upper"))
                .andExpect(jsonPath("$.guardrails.length()").value(2));
    }

    @Test
    void refusesTakenReservedAndInvalidValues() throws Exception {
        for (String name : new String[] {"upper b", "Rest", " - ", ""}) {
            saveRoutine(UUID.randomUUID(), "{\"name\":\"" + name + "\",\"exercises\":[]}")
                    .andExpect(status().isBadRequest());
        }
        saveRoutine(UUID.randomUUID(), "{\"name\":\"New\",\"exercises\":[{\"name\":\"Row\",\"sets\":0}]}")
                .andExpect(status().isBadRequest());
        saveSchedule("{\"MONDAY\":\"" + UUID.randomUUID() + "\"}").andExpect(status().isBadRequest());
        saveSchedule("{\"SOMEDAY\":null}").andExpect(status().isBadRequest());
    }

    @Test
    void aScheduleChangeStartsTodayAndLeavesEarlierDaysAlone() throws Exception {
        LocalDate today = LocalDate.now();
        DayOfWeek day = today.getDayOfWeek();
        String before = plans.getForDate(today.minusWeeks(1)).orElseThrow().workoutType();

        saveSchedule("{\"" + day + "\":\"" + UPPER_A + "\"}").andExpect(status().isOk());
        saveRoutine(UUID.fromString(UPPER_A), "{\"name\":\"Renamed\",\"exercises\":[]}");

        assertThat(plans.getForDate(today).orElseThrow().workoutType()).isEqualTo("Renamed");
        assertThat(plans.getForDate(today.plusWeeks(1)).orElseThrow().workoutType())
                .isEqualTo("Renamed");
        if (!before.equals("UPPER_A")) {
            assertThat(plans.getForDate(today.minusWeeks(1)).orElseThrow().workoutType())
                    .isEqualTo(before);
        }
        // A missing day stays as it is.
        DayOfWeek other = day.plus(1);
        assertThat(routines.getScheduleChanges().stream().filter(change -> change.dayOfWeek() == other))
                .hasSize(1);
    }

    @Test
    void deletingARoutineTurnsItsComingDaysIntoRest() throws Exception {
        saveRoutine(UUID.fromString(UPPER_A), "{\"name\":\"UPPER_A\",\"exercises\":[],\"archived\":true}")
                .andExpect(status().isOk());

        LocalDate monday = LocalDate.now().with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY));
        assertThat(plans.getForDate(monday).orElseThrow().workoutType()).isEqualTo("REST");
        assertThat(plans.getForDate(monday.minusWeeks(1)).orElseThrow().workoutType())
                .isEqualTo("UPPER_A");
        // Its name is free again.
        saveRoutine(UUID.randomUUID(), "{\"name\":\"Upper A\",\"exercises\":[]}")
                .andExpect(status().isOk());
    }

    private ResultActions saveRoutine(UUID id, String body) throws Exception {
        return mockMvc.perform(put("/api/routines/{id}", id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions saveSchedule(String body) throws Exception {
        return mockMvc.perform(
                put("/api/schedule").contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
