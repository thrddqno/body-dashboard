package com.antonio.bodydashboard.sync;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SyncOffTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void syncDoesNotExistUntilATokenIsConfigured() throws Exception {
        mockMvc.perform(post("/api/sync")
                        .header("Authorization", "Bearer ")
                        .contentType("application/json")
                        .content("{\"ops\":[]}"))
                .andExpect(status().isNotFound());
    }
}
