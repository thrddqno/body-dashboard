package com.antonio.bodydashboard.controller;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DayControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private WorkoutRepository workoutRepository;

    @BeforeEach
    void setUp() {
        workoutRepository.deleteAll();
    }

    @Test
    void returnsAnotherWeek() throws Exception {
        Workout workout = new Workout();
        workout.setDate(LocalDate.of(2026, 1, 6));
        workout.setWorkoutType("LOWER_A");
        workout.setStatus(WorkoutStatus.COMPLETED);
        workoutRepository.save(workout);

        mockMvc.perform(get("/api/days?from=2026-01-05&to=2026-01-11"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(7)))
                .andExpect(jsonPath("$[0].date").value("2026-01-05"))
                .andExpect(jsonPath("$[1].status").value("DONE"))
                .andExpect(jsonPath("$[1].session.id").value(workout.getId()));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "?from=2026-01-05",
                "?from=2026-01-11&to=2026-01-05",
                "?from=2000-01-01&to=2026-01-05",
                "?from=x&to=y"
            })
    void refusesARangeItCannotAnswer(String query) throws Exception {
        mockMvc.perform(get("/api/days" + query)).andExpect(status().isBadRequest());
    }
}
