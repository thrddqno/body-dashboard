package com.antonio.bodydashboard.service.ai.connector;

public class ConnectorException extends RuntimeException {
    public enum Code {
        NOT_INSTALLED("The CLI is not installed or could not start. Check its backend executable configuration."),
        SIGN_IN_REQUIRED("Sign in through the CLI in a terminal, then check again."),
        TIMEOUT("The AI connector timed out. Try again or increase its timeout."),
        BUSY("Another analysis or connection test is running. Try again when it finishes."),
        INVALID_RESPONSE("The connector did not return valid analysis. Check its model and try again."),
        FAILED("The connector failed. Check its sign-in, model access, or usage limits."),
        CONFIGURATION("The AI connector configuration could not be read or saved. Check its backend file permissions."),
        INVALID_SETTINGS(
                "Check the connector settings. Use a valid model and an HTTPS API URL without embedded credentials."),
        DISABLED("Select an AI connector under You, AI first.");
        public final String message;

        Code(String message) {
            this.message = message;
        }
    }

    private final Code code;

    public ConnectorException(Code code) {
        super(code.message);
        this.code = code;
    }

    public Code code() {
        return code;
    }
}
