package com.antonio.bodydashboard.controller;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutMoveRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.WorkoutService;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
class WorkoutMoveControllerTest {
    // A Monday, a gym day in the default schedule, and the Wednesday after it, a rest day.
    private static final String MONDAY = "2020-03-02";
    private static final String WEDNESDAY = "2020-03-04";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private WorkoutMoveRepository moveRepository;

    @Autowired
    private WorkoutRepository workoutRepository;

    @Autowired
    private WorkoutService workoutService;

    @BeforeEach
    @AfterEach
    void clear() {
        moveRepository.deleteAll();
        workoutRepository.deleteAll();
    }

    @Test
    void movesAGymDayAndUndoesIt() throws Exception {
        move(MONDAY, WEDNESDAY)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.toDate").value(WEDNESDAY))
                .andExpect(jsonPath("$.workoutType").value("UPPER_A"));
        week().andExpect(jsonPath("$[0].status").value("MOVED"))
                .andExpect(jsonPath("$[0].movedTo").value(WEDNESDAY))
                .andExpect(jsonPath("$[2].movedFrom").value(MONDAY))
                .andExpect(jsonPath("$[2].workoutType").value("UPPER_A"));

        mockMvc.perform(delete("/api/workout-moves/" + MONDAY)).andExpect(status().isNoContent());
        week().andExpect(jsonPath("$[0].status").value("MISSED"))
                .andExpect(jsonPath("$[2].status").value("REST"));
        // Nothing left to undo.
        mockMvc.perform(delete("/api/workout-moves/" + MONDAY)).andExpect(status().isNoContent());
    }

    @Test
    void refusesToUndoOnceTheMovedWorkoutIsDone() throws Exception {
        move(MONDAY, WEDNESDAY).andExpect(status().isOk());
        workoutService.create(new WorkoutRequest(
                LocalDate.parse(WEDNESDAY), "UPPER_A", WorkoutStatus.COMPLETED, null, List.of(), null));

        mockMvc.perform(delete("/api/workout-moves/" + MONDAY))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("already done on Wednesday")));
        week().andExpect(jsonPath("$[0].status").value("MOVED"))
                .andExpect(jsonPath("$[2].status").value("DONE"));
    }

    @Test
    void refusesADayThatIsTakenAndAMissingDate() throws Exception {
        move(MONDAY, WEDNESDAY).andExpect(status().isOk());
        move("2020-03-03", WEDNESDAY)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Wednesday already holds another moved workout"));
        mockMvc.perform(put("/api/workout-moves/" + MONDAY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.to").value("to is required"));
    }

    private ResultActions move(String from, String to) throws Exception {
        return mockMvc.perform(put("/api/workout-moves/" + from)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"to\":\"" + to + "\"}"));
    }

    private ResultActions week() throws Exception {
        return mockMvc.perform(get("/api/days?from=2020-03-02&to=2020-03-08"));
    }
}
