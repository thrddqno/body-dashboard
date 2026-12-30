package com.antonio.bodydashboard.exception;

/** The record is not the version that was on screen when someone chose to delete it. */
public class RecordChangedException extends RuntimeException {
    public RecordChangedException(String record) {
        super("This " + record + " was changed after you opened it. Check it, then delete it again.");
    }
}
