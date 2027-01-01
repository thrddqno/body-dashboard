package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.MissedReason;

/** @param reason null clears it */
public record MissedReasonRequest(MissedReason reason) {}
