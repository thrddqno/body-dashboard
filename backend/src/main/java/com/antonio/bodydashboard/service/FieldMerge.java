package com.antonio.bodydashboard.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Three-way merge of one record. A field changed on one side keeps that change; when both sides changed it to
 * different values, the newer edit wins.
 */
final class FieldMerge {
    private final boolean phoneIsNewer;
    private final List<String> keptFromServer = new ArrayList<>();
    private boolean replacedServer;

    FieldMerge(boolean phoneIsNewer) {
        this.phoneIsNewer = phoneIsNewer;
    }

    <T> T pick(String field, T base, T server, T phone) {
        return pick(field, base, server, phone, phoneIsNewer);
    }

    /** For fields that keep their own edit time. */
    <T> T pick(String field, T base, T server, T phone, boolean phoneIsNewer) {
        if (Objects.equals(phone, base) || Objects.equals(phone, server)) {
            return server;
        }
        if (Objects.equals(server, base)) {
            return phone;
        }
        if (phoneIsNewer) {
            replacedServer = true;
            return phone;
        }
        keptFromServer.add(field);
        return server;
    }

    /** Fields where the phone's change lost to a newer server edit. */
    List<String> keptFromServer() {
        return List.copyOf(keptFromServer);
    }

    /** Whether a phone change overwrote a different server edit. */
    boolean replacedServer() {
        return replacedServer;
    }

    // Canonical forms make equal values compare equal: 22.5 and 22.50, blank and missing notes.

    static BigDecimal canonical(BigDecimal value) {
        return value == null ? null : value.stripTrailingZeros();
    }

    static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
