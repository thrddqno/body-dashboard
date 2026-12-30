package com.antonio.bodydashboard.exception;

/** The phone changed a record that was deleted on the server. */
public class RecordDeletedException extends RuntimeException {
    public RecordDeletedException(String record) {
        super("This " + record + " was deleted on the server");
    }
}
