package com.antonio.bodydashboard.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.EnergyLevel;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import java.time.LocalDate;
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
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DailyLogControllerTest {

    private static final LocalDate DAY = LocalDate.of(2026, 8, 30);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private DailyLogRepository dailyLogRepository;

    @BeforeEach
    void setUp() {
        dailyLogRepository.deleteAll();
    }

    @Test
    void createsDailyLogThroughPut() throws Exception {
        DailyLogRequest request = new DailyLogRequest(
                420, 5200, EnergyLevel.AVERAGE, null, "Normal recovery", 2100, 130, null, null, null);

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.sleepMinutes").value(420))
                .andExpect(jsonPath("$.steps").value(5200))
                .andExpect(jsonPath("$.energy").value("AVERAGE"))
                .andExpect(jsonPath("$.painNotes").doesNotExist())
                .andExpect(jsonPath("$.recoveryNotes").value("Normal recovery"))
                .andExpect(jsonPath("$.estimatedCalories").value(2100))
                .andExpect(jsonPath("$.estimatedProteinGrams").value(130))
                .andExpect(jsonPath("$.createdAt").exists())
                .andExpect(jsonPath("$.updatedAt").exists());

        assertThat(dailyLogRepository.count()).isEqualTo(1);
    }

    @Test
    void updatesExistingDailyLogThroughPut() throws Exception {
        DailyLog existing = saveDailyLog(LocalDate.of(2026, 8, 30), 400, 3000, EnergyLevel.LOW);
        DailyLogRequest request = new DailyLogRequest(
                450, 6000, EnergyLevel.HIGH, "No pain", "Recovered well", 2300, 150, null, null, null);

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(existing.getId()))
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.sleepMinutes").value(450))
                .andExpect(jsonPath("$.steps").value(6000))
                .andExpect(jsonPath("$.energy").value("HIGH"))
                .andExpect(jsonPath("$.painNotes").value("No pain"))
                .andExpect(jsonPath("$.recoveryNotes").value("Recovered well"))
                .andExpect(jsonPath("$.estimatedCalories").value(2300))
                .andExpect(jsonPath("$.estimatedProteinGrams").value(150));

        assertThat(dailyLogRepository.count()).isEqualTo(1);
    }

    @Test
    void storesTimesFromBeforeAndAfterMidnightAndFillsOnlyMissingMinutes() throws Exception {
        patchLog("{'values':{'sleepStart':'2026-08-29T23:30','wakeTime':'2026-08-30T06:00:40'}}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sleepStart").value("2026-08-29T23:30:00"))
                .andExpect(jsonPath("$.wakeTime").value("2026-08-30T06:00:00"))
                .andExpect(jsonPath("$.sleepMinutes").value(390))
                .andExpect(jsonPath("$.importedFields").isEmpty());

        // One time only, and the minutes that are there now stay.
        patchLog("{'values':{'sleepStart':'2026-08-30T00:45'},'base':{'sleepStart':'2026-08-29T23:30'}}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sleepStart").value("2026-08-30T00:45:00"))
                .andExpect(jsonPath("$.wakeTime").value("2026-08-30T06:00:00"))
                .andExpect(jsonPath("$.sleepMinutes").value(390));

        // Emptying the minutes alone does not fill them again.
        patchLog("{'values':{'sleepMinutes':null},'base':{'sleepMinutes':390}}")
                .andExpect(jsonPath("$.sleepMinutes").doesNotExist())
                .andExpect(jsonPath("$.wakeTime").value("2026-08-30T06:00:00"));
        patchLog("{'values':{'wakeTime':null},'base':{'wakeTime':'2026-08-30T06:00'}}")
                .andExpect(jsonPath("$.wakeTime").doesNotExist())
                .andExpect(jsonPath("$.sleepStart").value("2026-08-30T00:45:00"));
    }

    @ParameterizedTest
    @CsvSource({
        "2026-08-30T06:00, 2026-08-30T06:00, wakeTime must be after sleepStart",
        "2026-08-30T07:00, 2026-08-30T06:00, wakeTime must be after sleepStart",
        "2026-08-29T06:00, 2026-08-30T06:00, sleepStart and wakeTime must be less than 24 hours apart",
        "2026-08-28T23:30, 2026-08-29T06:00, 'wakeTime must be on 2026-08-30, because a log''s date is the day you woke up'",
        "2026-08-28T23:30, , sleepStart must be on 2026-08-30 or the day before",
        "2026-08-29T15:30:00Z, 2026-08-30T06:00, Request body is malformed or contains invalid values",
        "2026-08-29T23:30+08:00, 2026-08-30T06:00, Request body is malformed or contains invalid values",
    })
    void refusesTimesThatCannotBeANight(String start, String wake, String message) throws Exception {
        patchLog("{'values':{'sleepStart':'" + start + "','wakeTime':" + (wake == null ? "null" : "'" + wake + "'")
                        + "}}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(message));
        assertThat(dailyLogRepository.count()).isZero();
    }

    @Test
    void checksAPartialEditAgainstTheSavedTime() throws Exception {
        patchLog("{'values':{'sleepStart':'2026-08-29T23:30','wakeTime':'2026-08-30T06:00'}}");
        patchLog("{'values':{'sleepStart':'2026-08-30T06:30'},'base':{'sleepStart':'2026-08-29T23:30'}}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("wakeTime must be after sleepStart"));
        assertThat(dailyLogRepository.findByDate(DAY).orElseThrow().getSleepStart())
                .isEqualTo(DAY.minusDays(1).atTime(23, 30));
    }

    @Test
    void aPageFromBeforeSleepTimesDoesNotEmptyThem() throws Exception {
        patchLog("{'values':{'sleepStart':'2026-08-29T23:30','wakeTime':'2026-08-30T06:00'}}");
        patchLog("{'values':{'sleepMinutes':390,'steps':5000},'base':{'id':1,'sleepMinutes':390,"
                        + "'sleepStart':'2026-08-29T23:30:00','wakeTime':'2026-08-30T06:00:00','importedFields':[]}}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps").value(5000))
                .andExpect(jsonPath("$.sleepStart").value("2026-08-29T23:30:00"))
                .andExpect(jsonPath("$.wakeTime").value("2026-08-30T06:00:00"));
    }

    @Test
    void keepsWhyABedtimeWasLateUntilItIsEmptied() throws Exception {
        patchLog("{'values':{'lateReason':'CANT_SLEEP'}}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lateReason").value("CANT_SLEEP"));
        // From a page that does not know the field.
        patchLog("{'values':{'steps':5000},'base':{'lateReason':'CANT_SLEEP'}}")
                .andExpect(jsonPath("$.lateReason").value("CANT_SLEEP"));
        patchLog("{'values':{'lateReason':null},'base':{'lateReason':'CANT_SLEEP'}}")
                .andExpect(jsonPath("$.lateReason").doesNotExist());
        patchLog("{'values':{'lateReason':'BORED'}}").andExpect(status().isBadRequest());
    }

    @Test
    void oldLogsKeepTheirMinutesWithoutTimes() throws Exception {
        saveDailyLog(DAY, 400, 3000, EnergyLevel.LOW);
        patchLog("{'values':{'steps':4000},'base':{'steps':3000}}")
                .andExpect(jsonPath("$.sleepMinutes").value(400))
                .andExpect(jsonPath("$.sleepStart").doesNotExist())
                .andExpect(jsonPath("$.wakeTime").doesNotExist());
    }

    private ResultActions patchLog(String body) throws Exception {
        return mockMvc.perform(patch("/api/daily-logs/{date}", DAY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body.replace('\'', '"')));
    }

    @Test
    void rejectsNegativeValues() throws Exception {
        DailyLogRequest request =
                new DailyLogRequest(-1, -1, EnergyLevel.AVERAGE, null, null, -1, -1, null, null, null);

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Request validation failed"))
                .andExpect(
                        jsonPath("$.fieldErrors.sleepMinutes").value("sleepMinutes must be greater than or equal to 0"))
                .andExpect(jsonPath("$.fieldErrors.steps").value("steps must be greater than or equal to 0"))
                .andExpect(jsonPath("$.fieldErrors.estimatedCalories")
                        .value("estimatedCalories must be greater than or equal to 0"))
                .andExpect(jsonPath("$.fieldErrors.estimatedProteinGrams")
                        .value("estimatedProteinGrams must be greater than or equal to 0"));
    }

    @Test
    void rejectsMalformedJsonAndEnergyValue() throws Exception {
        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"energy\":\"EXHAUSTED\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Request body is malformed or contains invalid values"));

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"steps\":"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"))
                .andExpect(jsonPath("$.fieldErrors").isEmpty());
    }

    @Test
    void emptyPutFullyReplacesExistingValues() throws Exception {
        saveDailyLog(LocalDate.of(2026, 8, 30), 400, 3000, EnergyLevel.LOW);

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.sleepMinutes").doesNotExist())
                .andExpect(jsonPath("$.steps").doesNotExist())
                .andExpect(jsonPath("$.energy").doesNotExist());

        DailyLog replaced =
                dailyLogRepository.findByDate(LocalDate.of(2026, 8, 30)).orElseThrow();
        assertThat(replaced.getSleepMinutes()).isNull();
        assertThat(replaced.getSteps()).isNull();
        assertThat(replaced.getEnergy()).isNull();
    }

    @Test
    void keepsStepsChangedElsewhereWhenOnlyEnergyIsSaved() throws Exception {
        DailyLog opened = saveDailyLog(DAY, 400, 3000, EnergyLevel.LOW);
        opened.setSteps(9000);
        dailyLogRepository.save(opened);

        patchDay("""
                {"values": {"sleepMinutes": 400, "steps": 3000, "energy": "HIGH"},
                 "base": {"sleepMinutes": 400, "steps": 3000, "energy": "LOW"}}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps").value(9000))
                .andExpect(jsonPath("$.energy").value("HIGH"))
                .andExpect(jsonPath("$.sleepMinutes").value(400));
    }

    @Test
    void emptiesOnlyTheFieldThatWasClearedOnPurpose() throws Exception {
        saveDailyLog(DAY, 400, 3000, EnergyLevel.LOW);

        patchDay("""
                {"values": {"steps": 3000, "energy": "LOW"},
                 "base": {"sleepMinutes": 400, "steps": 3000, "energy": "LOW"}}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sleepMinutes").doesNotExist())
                .andExpect(jsonPath("$.steps").value(3000))
                .andExpect(jsonPath("$.energy").value("LOW"));
    }

    @Test
    void theSaveBeingMadeWinsWhenTheSameFieldAlsoChangedElsewhere() throws Exception {
        saveDailyLog(DAY, 400, 9000, EnergyLevel.LOW);

        patchDay("""
                {"values": {"sleepMinutes": 400, "steps": 7000, "energy": "LOW"},
                 "base": {"sleepMinutes": 400, "steps": 3000, "energy": "LOW"}}""").andExpect(status().isOk()).andExpect(jsonPath("$.steps").value(7000));
    }

    @Test
    void savesADayWithoutARecordAndKeepsOneMadeMeanwhile() throws Exception {
        patchDay("""
                {"values": {"energy": "HIGH"}, "base": null}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.energy").value("HIGH"));

        // This form was also opened before the day had a record.
        patchDay("""
                {"values": {"steps": 5000}, "base": null}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps").value(5000))
                .andExpect(jsonPath("$.energy").value("HIGH"));

        assertThat(dailyLogRepository.count()).isEqualTo(1);
    }

    @Test
    void anUnchangedFormIsNotAnEdit() throws Exception {
        saveDailyLog(DAY, 400, 3000, EnergyLevel.LOW);

        String same = "{\"sleepMinutes\": 400, \"steps\": 3000, \"energy\": \"LOW\"}";
        patchDay("{\"values\": " + same + ", \"base\": " + same + "}").andExpect(status().isOk());

        assertThat(dailyLogRepository.findByDate(DAY).orElseThrow().getEditedAt())
                .isNull();
    }

    @Test
    void refusesInvalidChangesAndNamesTheField() throws Exception {
        patchDay("""
                {"values": {"steps": -1}, "base": null}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['values.steps']").value("steps must be greater than or equal to 0"));
        patchDay("{}").andExpect(status().isBadRequest());
        assertThat(dailyLogRepository.count()).isZero();
    }

    private ResultActions patchDay(String body) throws Exception {
        return mockMvc.perform(patch("/api/daily-logs/{date}", DAY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    @Test
    void returnsApiErrorForMalformedPathDate() throws Exception {
        mockMvc.perform(get("/api/daily-logs/not-a-date"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Request path contains an invalid value"));
    }

    @Test
    void retrievesExistingDate() throws Exception {
        DailyLog dailyLog = saveDailyLog(LocalDate.of(2026, 8, 30), 420, 5200, EnergyLevel.AVERAGE);

        mockMvc.perform(get("/api/daily-logs/{date}", "2026-08-30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(dailyLog.getId()))
                .andExpect(jsonPath("$.date").value("2026-08-30"))
                .andExpect(jsonPath("$.sleepMinutes").value(420))
                .andExpect(jsonPath("$.steps").value(5200))
                .andExpect(jsonPath("$.energy").value("AVERAGE"));
    }

    @Test
    void returnsNotFoundForMissingDate() throws Exception {
        mockMvc.perform(get("/api/daily-logs/{date}", "2026-08-30"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Daily log not found for date: 2026-08-30"));
    }

    @Test
    void upsertKeepsOneRecordPerDate() throws Exception {
        DailyLogRequest firstRequest =
                new DailyLogRequest(420, 5200, EnergyLevel.AVERAGE, null, null, 2100, 130, null, null, null);
        DailyLogRequest secondRequest =
                new DailyLogRequest(360, 8000, EnergyLevel.HIGH, null, "Better activity", 2200, 140, null, null, null);

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(firstRequest)))
                .andExpect(status().isOk());
        Long createdId = dailyLogRepository
                .findByDate(LocalDate.of(2026, 8, 30))
                .orElseThrow()
                .getId();

        mockMvc.perform(put("/api/daily-logs/{date}", "2026-08-30")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(secondRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(createdId))
                .andExpect(jsonPath("$.steps").value(8000))
                .andExpect(jsonPath("$.recoveryNotes").value("Better activity"));

        assertThat(dailyLogRepository.count()).isEqualTo(1);
    }

    @Test
    void listsDailyLogsWithinDateRangeOrderedAscending() throws Exception {
        saveDailyLog(LocalDate.of(2026, 8, 30), 420, 5200, EnergyLevel.AVERAGE);
        DailyLog mid = saveDailyLog(LocalDate.of(2026, 8, 31), 360, 6000, EnergyLevel.HIGH);
        saveDailyLog(LocalDate.of(2026, 9, 1), 450, 8000, EnergyLevel.VERY_HIGH);
        saveDailyLog(LocalDate.of(2026, 9, 2), 300, 4000, EnergyLevel.LOW);

        mockMvc.perform(get("/api/daily-logs").param("from", "2026-08-31").param("to", "2026-09-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].date").value("2026-08-31"))
                .andExpect(jsonPath("$[0].id").value(mid.getId()))
                .andExpect(jsonPath("$[1].date").value("2026-09-01"));
    }

    private DailyLog saveDailyLog(LocalDate date, Integer sleepMinutes, Integer steps, EnergyLevel energy) {
        DailyLog dailyLog = new DailyLog();
        dailyLog.setDate(date);
        dailyLog.setSleepMinutes(sleepMinutes);
        dailyLog.setSteps(steps);
        dailyLog.setEnergy(energy);
        return dailyLogRepository.save(dailyLog);
    }

    @Test
    void rejectsReversedDateRange() throws Exception {
        mockMvc.perform(get("/api/daily-logs").param("from", "2026-09-10").param("to", "2026-09-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Daily log date range 'from' must not be after 'to'"));
    }
}
