package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.EnergyLevel;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record DailyLogRequest(
        @PositiveOrZero(message = "sleepMinutes must be greater than or equal to 0")
        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        Integer sleepMinutes,

        @PositiveOrZero(message = "steps must be greater than or equal to 0")
        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        Integer steps,

        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        EnergyLevel energy,

        @Size(max = 4000, message = "painNotes must be at most 4000 characters")
        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        String painNotes,

        @Size(max = 4000, message = "recoveryNotes must be at most 4000 characters")
        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        String recoveryNotes,

        @PositiveOrZero(message = "estimatedCalories must be greater than or equal to 0")
        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        Integer estimatedCalories,

        @PositiveOrZero(message = "estimatedProteinGrams must be greater than or equal to 0")
        @org.springframework.ai.mcp.annotation.McpToolParam(required = false)
        Integer estimatedProteinGrams) {}
