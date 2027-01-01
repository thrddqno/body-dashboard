package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;
import tools.jackson.databind.node.ObjectNode;

/**
 * An edited form. A field that is the same in both was left alone.
 *
 * @param base what the form showed when it opened, or null when the day had no log
 */
@JsonDeserialize(using = DailyLogChanges.Reader.class)
public record DailyLogChanges(
        @NotNull(message = "values is required") @Valid DailyLogRequest values, DailyLogRequest base) {

    /**
     * A page from before these fields existed sends them back in {@code base} but not in {@code values}. It never
     * showed them, so that is not a request to empty them.
     */
    static class Reader extends ValueDeserializer<DailyLogChanges> {
        private static final List<String> NEWER_FIELDS = List.of("sleepStart", "wakeTime", "lateReason");

        @Override
        public DailyLogChanges deserialize(JsonParser parser, DeserializationContext context) {
            JsonNode changes = context.readTree(parser);
            JsonNode values = changes.get("values");
            JsonNode base = changes.get("base");
            if (values instanceof ObjectNode sent && base instanceof ObjectNode started) {
                NEWER_FIELDS.stream().filter(field -> !sent.has(field)).forEach(started::remove);
            }
            return new DailyLogChanges(read(values, context), read(base, context));
        }

        private static DailyLogRequest read(JsonNode node, DeserializationContext context) {
            return node == null || node.isNull() ? null : context.readTreeAsValue(node, DailyLogRequest.class);
        }
    }
}
