package com.example.books;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** Integer and not int: a missing number would silently become 0 with int. */
public record NewBook(@NotBlank String title, @NotBlank String author, @NotNull @Min(1) Integer pages) {
    public NewBook {
        title = title == null ? null : title.strip();
        author = author == null ? null : author.strip();
    }
}
