package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.EnergyLevel;
import com.antonio.bodydashboard.entity.LateReason;
import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.OptBoolean;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import org.springframework.ai.mcp.annotation.McpToolParam;

public record DailyLogRequest(
        @PositiveOrZero(message = "sleepMinutes must be greater than or equal to 0") @McpToolParam(required = false)
        Integer sleepMinutes,

        @PositiveOrZero(message = "steps must be greater than or equal to 0") @McpToolParam(required = false)
        Integer steps,

        @McpToolParam(required = false) EnergyLevel energy,

        @Size(max = 4000, message = "painNotes must be at most 4000 characters") @McpToolParam(required = false)
        String painNotes,

        @Size(max = 4000, message = "recoveryNotes must be at most 4000 characters") @McpToolParam(required = false)
        String recoveryNotes,

        @PositiveOrZero(message = "estimatedCalories must be greater than or equal to 0")
        @McpToolParam(required = false)
        Integer estimatedCalories,

        @PositiveOrZero(message = "estimatedProteinGrams must be greater than or equal to 0")
        @McpToolParam(required = false)
        Integer estimatedProteinGrams,

        // Strict, because a lenient reader drops the Z of a UTC time and keeps the wrong hour.
        @JsonFormat(lenient = OptBoolean.FALSE)
        @McpToolParam(
                required = false,
                description =
                        "When sleep began, as local Asia/Manila time YYYY-MM-DDTHH:mm without Z or offset. Often the day before the log's date.")
        LocalDateTime sleepStart,

        @JsonFormat(lenient = OptBoolean.FALSE)
        @McpToolParam(
                required = false,
                description =
                        "When you woke up, as local Asia/Manila time YYYY-MM-DDTHH:mm without Z or offset. Must be on the log's date.")
        LocalDateTime wakeTime,

        @McpToolParam(
                required = false,
                description = "Why the bedtime was late, only when the user said so. Never guess it.")
        LateReason lateReason) {}
