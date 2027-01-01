package com.antonio.bodydashboard.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.repository.ActivityRepository;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
class ActivityControllerTest {
    // A rest day in the default schedule.
    private static final String WEDNESDAY = "2020-03-04";

    private final UUID id = UUID.randomUUID();

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ActivityRepository repository;

    @BeforeEach
    @AfterEach
    void clear() {
        repository.deleteAll();
    }

    @Test
    void savesAnActivityOnARestDayChangesAndDeletesIt() throws Exception {
        String body = "{\"date\":\"" + WEDNESDAY + "\",\"name\":\" Badminton \"}";
        // Sent twice, such as after a lost answer.
        save(body).andExpect(status().isOk());
        save(body).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Badminton"));
        day().andExpect(jsonPath("$[0].status").value("REST"))
                .andExpect(jsonPath("$[0].activities", hasSize(1)))
                .andExpect(jsonPath("$[0].activities[0].minutes").isEmpty());

        save("{\"date\":\"" + WEDNESDAY + "\",\"name\":\"Badminton\",\"minutes\":90,\"note\":\"Doubles\"}")
                .andExpect(status().isOk());
        day().andExpect(jsonPath("$[0].activities[0].minutes").value(90))
                .andExpect(jsonPath("$[0].activities[0].note").value("Doubles"));

        for (int i = 0; i < 2; i++) {
            mockMvc.perform(delete("/api/activities/" + id)).andExpect(status().isNoContent());
        }
        day().andExpect(jsonPath("$[0].activities", hasSize(0)));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{\"date\":\"2020-03-04\",\"name\":\" \"}",
                "{\"name\":\"Badminton\"}",
                "{\"date\":\"2199-01-01\",\"name\":\"Badminton\"}",
                "{\"date\":\"2020-03-04\",\"name\":\"Badminton\",\"minutes\":0}",
                "{\"date\":\"2020-03-04\",\"name\":\"Badminton\",\"minutes\":1441}"
            })
    void refusesAnActivityItCannotKeep(String body) throws Exception {
        save(body).andExpect(status().isBadRequest());
        assertThat(repository.count()).isZero();
    }

    private ResultActions save(String body) throws Exception {
        return mockMvc.perform(put("/api/activities/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions day() throws Exception {
        return mockMvc.perform(get("/api/days?from=" + WEDNESDAY + "&to=" + WEDNESDAY))
                .andExpect(status().isOk());
    }
}
