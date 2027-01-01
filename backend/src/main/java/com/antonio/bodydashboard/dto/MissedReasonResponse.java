package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.MissedReason;
import java.time.LocalDate;

public record MissedReasonResponse(LocalDate date, MissedReason reason) {}
