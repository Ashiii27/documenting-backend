package com.example.books;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Spring creates one BookStore and shares it between every request, and requests run on many
 * threads at once. `synchronized` lets only one thread in at a time.
 */
@Component
public class BookStore {
    private final Map<Long, Book> books = new LinkedHashMap<>(); // keeps the order things were added
    private long nextId = 1;

    // The check and the save are one locked step, so nobody can get in between.
    public synchronized Book add(NewBook input) {
        if (books.values().stream().anyMatch(b -> b.title().equals(input.title()))) {
            throw new ApiException(409, "conflict", "a book called \"" + input.title() + "\" already exists");
        }
        var book = new Book(nextId++, input.title(), input.author(), input.pages());
        books.put(book.id(), book);
        return book;
    }

    public synchronized Book get(long id) {
        var book = books.get(id);
        if (book == null) throw ApiException.notFound("no such book");
        return book;
    }

    public synchronized void delete(long id) {
        if (books.remove(id) == null) throw ApiException.notFound("no such book");
    }

    public synchronized List<Book> list(int limit, int offset) {
        return books.values().stream().skip(offset).limit(limit).toList();
    }

    public synchronized int count() {
        return books.size();
    }
}
