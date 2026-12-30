package com.example.books;

public class ApiException extends RuntimeException {
    final int status;
    final String code;

    ApiException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    static ApiException notFound(String message) {
        return new ApiException(404, "not_found", message);
    }
}
