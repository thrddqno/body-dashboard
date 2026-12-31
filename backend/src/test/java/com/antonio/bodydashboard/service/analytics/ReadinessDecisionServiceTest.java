package com.antonio.bodydashboard.service.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ReadinessDecisionServiceTest {

    private static final FitnessGoals GOALS = new FitnessGoals(
            LocalDate.of(2026, 1, 5),
            new BigDecimal("90"),
            new BigDecimal("82"),
            new BigDecimal("78"),
            new BigDecimal("79"),
            2200,
            2600,
            2800,
            new BigDecimal("0.4"),
            new BigDecimal("0.9"));

    private final ReadinessDecisionService service = new ReadinessDecisionService(GOALS);

    @Test
    void returnsInsufficientDataWhenNoWeightAdherenceOrSleepIsAvailable() {
        ReadinessDecision decision =
                service.decide(new ReadinessDecision.Inputs(Optional.empty(), Optional.empty(), Optional.empty()));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.INSUFFICIENT_DATA);
        assertThat(decision.sufficientData()).isFalse();
        assertThat(decision.factors()).containsExactly("No weekly weight, adherence, or sleep data is available.");
    }

    @Test
    void decidesDeloadWhenSleepIsBelowThreshold() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.30")),
                Optional.of(new BigDecimal("90.0")),
                Optional.of(new BigDecimal("5.5"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.DELOAD);
        assertThat(decision.sufficientData()).isTrue();
        assertThat(decision.factors())
                .anySatisfy(factor -> assertThat(factor).contains("Sleep averaged 5.5h", "recovery threshold"));
    }

    @Test
    void decidesDeloadWhenAdherenceIsBelowFloor() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.30")),
                Optional.of(new BigDecimal("40.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.DELOAD);
        assertThat(decision.sufficientData()).isTrue();
    }

    @Test
    void decidesProgressWhenWeightOnTrackAndAdherenceGood() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.50")),
                Optional.of(new BigDecimal("80.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.PROGRESS);
        assertThat(decision.sufficientData()).isTrue();
    }

    @Test
    void decidesMaintainWhenWeightOnTrackButAdherenceIsLacking() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.50")),
                Optional.of(new BigDecimal("55.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.MAINTAIN);
        assertThat(decision.sufficientData()).isTrue();
    }

    @Test
    void decidesMaintainJustBelowMinimumLossPaceDespiteGoodAdherence() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.39")),
                Optional.of(new BigDecimal("85.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.MAINTAIN);
        assertThat(decision.sufficientData()).isTrue();
        assertThat(decision.factors())
                .anySatisfy(factor -> assertThat(factor).contains("below the 0.4kg weekly loss pace"));
    }

    @Test
    void decidesProgressAtMaximumLossPace() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.90")),
                Optional.of(new BigDecimal("85.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.PROGRESS);
    }

    @Test
    void decidesMaintainAboveMaximumLossPace() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.91")),
                Optional.of(new BigDecimal("85.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.MAINTAIN);
        assertThat(decision.factors())
                .anySatisfy(factor -> assertThat(factor).contains("above the 0.9kg weekly loss pace"));
    }

    @Test
    void doesNotClassifyWeightGainAsOnTargetLoss() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("0.50")),
                Optional.of(new BigDecimal("85.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.MAINTAIN);
        assertThat(decision.factors())
                .anySatisfy(factor -> assertThat(factor).contains("+0.50kg", "below the 0.4kg weekly loss pace"));
    }

    @Test
    void decidesFromPartialDataWhenOnlySleepIsPresent() {
        ReadinessDecision decision = service.decide(
                new ReadinessDecision.Inputs(Optional.empty(), Optional.empty(), Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.verdict()).isEqualTo(ReadinessDecision.Verdict.MAINTAIN);
        assertThat(decision.sufficientData()).isTrue();
    }

    @Test
    void referencesTheActiveStage1Target() {
        ReadinessDecision decision = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.50")),
                Optional.of(new BigDecimal("80.0")),
                Optional.of(new BigDecimal("8.0"))));

        assertThat(decision.factors()).anySatisfy(factor -> {
            assertThat(factor).contains("82kg target");
            assertThat(factor).doesNotContain("78kg");
            assertThat(factor).doesNotContain("79kg");
        });
    }

    @Test
    void decideForWeekUsesInWeekWeightChangeAndConvertsSleepMinutesToHours() {
        LocalDate monday = LocalDate.of(2026, 9, 7);
        LocalDate sunday = monday.plusDays(6);

        ReadinessDecision decision = service.decideForWeek(
                new BodyPeriodAnalyticsSummary(
                        Optional.of(new BigDecimal("85.0")), Optional.of(new BigDecimal("-0.30"))),
                new RecoveryAnalyticsSummary(
                        monday, sunday, Optional.of(new BigDecimal("330")), Optional.empty(), 0, 1, 0),
                new WorkoutAnalyticsSummary(
                        monday, sunday, 3, 3, 0, 0, 0, Optional.of(new BigDecimal("90.0")), List.of(), List.of()));

        ReadinessDecision expected = service.decide(new ReadinessDecision.Inputs(
                Optional.of(new BigDecimal("-0.30")),
                Optional.of(new BigDecimal("90.0")),
                Optional.of(new BigDecimal("5.5"))));
        assertThat(decision).isEqualTo(expected);
    }
}
