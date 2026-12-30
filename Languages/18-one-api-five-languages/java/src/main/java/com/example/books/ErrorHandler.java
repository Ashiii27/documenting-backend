package com.example.books;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.databind.exc.MismatchedInputException;

/** Turns every exception into the same JSON shape. */
@RestControllerAdvice
public class ErrorHandler {
    private static final Logger log = LoggerFactory.getLogger(ErrorHandler.class);

    record FieldProblem(String field, String message) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record ApiError(String code, String message, List<FieldProblem> details) {}

    record Body(ApiError error) {}

    private static ResponseEntity<Body> reply(int status, String code, String message, List<FieldProblem> details) {
        return ResponseEntity.status(status).body(new Body(new ApiError(code, message, details)));
    }

    @ExceptionHandler
    ResponseEntity<Body> ours(ApiException e) {
        return reply(e.status, e.code, e.getMessage(), null);
    }

    @ExceptionHandler
    ResponseEntity<Body> invalidBody(MethodArgumentNotValidException e) {
        var details = e.getFieldErrors().stream()
                .map(f -> new FieldProblem(f.getField(), f.getDefaultMessage()))
                .toList();
        return reply(422, "validation_failed", "the book is not valid", details);
    }

    @ExceptionHandler
    ResponseEntity<Body> unreadableBody(HttpMessageNotReadableException e) {
        // Valid JSON with a field of the wrong type is a different mistake from broken JSON.
        if (e.getCause() instanceof MismatchedInputException wrong) {
            var path = wrong.getPath(); // empty when the body as a whole is wrong, such as a list
            var field = path.isEmpty() ? "body" : path.getLast().getPropertyName();
            return reply(422, "validation_failed", "the book is not valid",
                    List.of(new FieldProblem(field, "has the wrong type")));
        }
        return reply(400, "bad_request", "the body is not valid JSON", null);
    }

    @ExceptionHandler({MethodArgumentTypeMismatchException.class, HandlerMethodValidationException.class})
    ResponseEntity<Body> badUrl(Exception e) {
        return reply(400, "bad_request", "a value in the URL is not valid", null);
    }

    @ExceptionHandler
    ResponseEntity<Body> unknownUrl(NoResourceFoundException e) {
        return reply(404, "not_found", "no such URL", null);
    }

    @ExceptionHandler
    ResponseEntity<Body> everythingElse(Exception e) {
        if (e instanceof ErrorResponse known) { // Spring's own errors, such as 405 and 415
            return reply(known.getStatusCode().value(), "error", e.getMessage(), null);
        }
        log.error("unexpected error", e);
        return reply(500, "internal_error", "something went wrong", null);
    }
}
