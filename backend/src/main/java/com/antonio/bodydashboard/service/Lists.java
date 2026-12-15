package com.antonio.bodydashboard.service;

import java.util.List;

public final class Lists {
    private Lists() {}

    public static <T> List<T> nullSafe(List<T> values) {
        return values == null ? List.of() : values;
    }
}
