package com.antonio.bodydashboard.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BodyMetricControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private BodyMetricRepository bodyMetricRepository;

    @BeforeEach
    void setUp() {
        bodyMetricRepository.deleteAll();
    }

    @Test
    void createsBodyMetric() throws Exception {
        BodyMetricRequest request = new BodyMetricRequest(
                LocalDate.of(2026, 8, 30), new BigDecimal("111.75"), new BigDecimal("110.0"), new BigDecimal("32.0"));

        mockMvc.perform(post("/api/body-metrics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(header().string(
                                "Location",
                                endsWith("/api/body-metrics/"
                                        + bodyMetricRepository
                                                .findAll()
                                                .getFirst()
                                                .getId())))
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.weightKg").value(111.75))
                .andExpect(jsonPath("$.waistCm").value(110.0))
                .andExpect(jsonPath("$.bodyFatPercentage").value(32.0))
                .andExpect(jsonPath("$.createdAt").exists());
    }

    @Test
    void correctsOnlyWhatTheFormChanged() throws Exception {
        long id = saved("81.50", "90.0");

        // The form opened before the waist was changed elsewhere, then only the weight was corrected.
        correct(id, "{\"date\":\"2026-08-30\",\"weightKg\":80.5,\"waistCm\":88}", """
                {"date":"2026-08-30","weightKg":81.5,"waistCm":88}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.weightKg").value(80.5))
                .andExpect(jsonPath("$.waistCm").value(90.0));

        correct(id, "{\"date\":\"2026-08-30\",\"weightKg\":80.5}", """
                {"date":"2026-08-30","weightKg":80.5,"waistCm":90}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.waistCm").doesNotExist());
    }

    @Test
    void refusesACorrectionThatIsInvalidMovesTheDateOrHasNoRecord() throws Exception {
        long id = saved("81.50", null);
        String base = "{\"date\":\"2026-08-30\",\"weightKg\":81.5}";

        correct(id, "{\"date\":\"2026-08-30\",\"weightKg\":0}", base)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['values.weightKg']").exists());
        correct(id, "{\"date\":\"2026-08-31\",\"weightKg\":80}", base).andExpect(status().isBadRequest());
        correct(id, base, "null").andExpect(status().isBadRequest());
        correct(id + 1, base, base).andExpect(status().isNotFound());
        assertThat(bodyMetricRepository.findById(id).orElseThrow().getWeightKg())
                .isEqualByComparingTo("81.5");
    }

    @Test
    void deletesTheVersionThatWasSeenAndDoesNoHarmTwice() throws Exception {
        long id = saved("81.50", "90.0");
        delete(id, "{\"date\":\"2026-08-30\",\"weightKg\":81.5}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString("changed")));
        assertThat(bodyMetricRepository.count()).isEqualTo(1);

        String seen = "{\"id\":1,\"date\":\"2026-08-30\",\"weightKg\":81.5,\"waistCm\":90}";
        delete(id, seen).andExpect(status().isNoContent());
        assertThat(bodyMetricRepository.count()).isZero();
        delete(id, seen).andExpect(status().isNoContent());
        delete(id + 1, seen).andExpect(status().isNotFound());

        saved("80", null);
        assertThat(bodyMetricRepository.count()).isEqualTo(1);
    }

    private ResultActions delete(long id, String seen) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.delete("/api/body-metrics/{id}", id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(seen));
    }

    private long saved(String weight, String waist) {
        BodyMetric metric = new BodyMetric();
        metric.setDate(LocalDate.of(2026, 8, 30));
        metric.setWeightKg(new BigDecimal(weight));
        metric.setWaistCm(waist == null ? null : new BigDecimal(waist));
        return bodyMetricRepository.save(metric).getId();
    }

    private ResultActions correct(long id, String values, String base) throws Exception {
        return mockMvc.perform(patch("/api/body-metrics/{id}", id)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"values\":" + values + ",\"base\":" + base + "}"));
    }

    @Test
    void rejectsMissingRequiredFields() throws Exception {
        mockMvc.perform(post("/api/body-metrics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Request validation failed"))
                .andExpect(jsonPath("$.fieldErrors.date").value("date is required"))
                .andExpect(jsonPath("$.fieldErrors.weightKg").value("weightKg is required"));
    }

    @Test
    void rejectsNonPositiveWeight() throws Exception {
        BodyMetricRequest request = new BodyMetricRequest(
                LocalDate.of(2026, 8, 30), BigDecimal.ZERO, new BigDecimal("110.0"), new BigDecimal("32.0"));

        mockMvc.perform(post("/api/body-metrics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.weightKg").value("weightKg must be positive"));
    }

    @Test
    void rejectsValuesOutsideDatabasePrecisionAndScale() throws Exception {
        BodyMetricRequest request = new BodyMetricRequest(
                LocalDate.of(2026, 8, 30),
                new BigDecimal("10000.00"),
                new BigDecimal("10000.00"),
                new BigDecimal("18.555"));

        mockMvc.perform(post("/api/body-metrics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.weightKg").exists())
                .andExpect(jsonPath("$.fieldErrors.waistCm").exists())
                .andExpect(jsonPath("$.fieldErrors.bodyFatPercentage").exists());
    }

    @Test
    void rejectsDuplicateDate() throws Exception {
        BodyMetricRequest request = new BodyMetricRequest(
                LocalDate.of(2026, 8, 30), new BigDecimal("111.75"), new BigDecimal("110.0"), new BigDecimal("32.0"));

        mockMvc.perform(post("/api/body-metrics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/body-metrics")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Body metric already exists for date: 2026-08-30"));
    }

    @Test
    void returnsAllBodyMetricsOrderedByDateDescending() throws Exception {
        saveBodyMetric(LocalDate.of(2026, 8, 28), "112.00");
        saveBodyMetric(LocalDate.of(2026, 8, 30), "111.75");
        saveBodyMetric(LocalDate.of(2026, 8, 29), "111.90");

        mockMvc.perform(get("/api/body-metrics"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].date").value("2026-08-30"))
                .andExpect(jsonPath("$[1].date").value("2026-08-29"))
                .andExpect(jsonPath("$[2].date").value("2026-08-28"));
    }

    @Test
    void returnsBodyMetricsWithinDateRangeOrderedAscending() throws Exception {
        saveBodyMetric(LocalDate.of(2026, 8, 28), "112.00");
        saveBodyMetric(LocalDate.of(2026, 8, 29), "111.90");
        saveBodyMetric(LocalDate.of(2026, 8, 30), "111.75");
        saveBodyMetric(LocalDate.of(2026, 8, 31), "111.60");

        mockMvc.perform(get("/api/body-metrics").param("from", "2026-08-29").param("to", "2026-08-30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].date").value("2026-08-29"))
                .andExpect(jsonPath("$[1].date").value("2026-08-30"));
    }

    @Test
    void returnsOneBodyMetric() throws Exception {
        BodyMetric bodyMetric = saveBodyMetric(LocalDate.of(2026, 8, 30), "111.75");

        mockMvc.perform(get("/api/body-metrics/{id}", bodyMetric.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(bodyMetric.getId()))
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.weightKg").value(111.75));
    }

    @Test
    void returnsNotFoundForMissingBodyMetric() throws Exception {
        mockMvc.perform(get("/api/body-metrics/{id}", 999L))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Body metric not found for id: 999"));
    }

    @Test
    void returnsApiErrorForMalformedId() throws Exception {
        mockMvc.perform(get("/api/body-metrics/not-a-number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.message").value("Request path contains an invalid value"))
                .andExpect(jsonPath("$.fieldErrors").isEmpty());
    }

    private BodyMetric saveBodyMetric(LocalDate date, String weightKg) {
        BodyMetric bodyMetric = new BodyMetric();
        bodyMetric.setDate(date);
        bodyMetric.setWeightKg(new BigDecimal(weightKg));
        return bodyMetricRepository.save(bodyMetric);
    }

    @Test
    void rejectsReversedDateRange() throws Exception {
        mockMvc.perform(get("/api/body-metrics").param("from", "2026-09-10").param("to", "2026-09-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Body metric date range 'from' must not be after 'to'"));
    }

    @Test
    void rejectsHalfOpenDateRange() throws Exception {
        mockMvc.perform(get("/api/body-metrics").param("from", "2026-09-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Body metric date range requires both 'from' and 'to'"));
    }
}
