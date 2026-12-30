package com.example.books;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.net.URI;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class BookController {
    private final BookStore store;

    BookController(BookStore store) { // Spring passes the store in
        this.store = store;
    }

    record Page(List<Book> data, int total) {}

    @GetMapping("/health")
    Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @GetMapping("/books")
    Page list(
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit,
            @RequestParam(defaultValue = "0") @Min(0) int offset) {
        return new Page(store.list(limit, offset), store.count());
    }

    @PostMapping("/books")
    ResponseEntity<Book> create(@Valid @RequestBody NewBook input) {
        var book = store.add(input);
        return ResponseEntity.created(URI.create("/books/" + book.id())).body(book);
    }

    @GetMapping("/books/{id}")
    Book get(@PathVariable long id) {
        return store.get(id);
    }

    @DeleteMapping("/books/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) {
        store.delete(id);
    }
}
