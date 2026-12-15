package com.antonio.bodydashboard.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.service.TrainingPlanService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class InternalErrorResponseTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private TrainingPlanService trainingPlanService;

    @Test
    void internalStateFailuresReturnGenericServerError() throws Exception {
        when(trainingPlanService.getForDate(any(), any()))
                .thenThrow(new IllegalStateException("Stored training plan is invalid"));

        mockMvc.perform(get("/api/training-plans/2026-09-01"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value("The server could not complete the request"))
                .andExpect(content().string(not(containsString("Stored training plan"))));
    }
}
