from typing import Annotated

from fastapi import FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StringConstraints
from starlette.exceptions import HTTPException

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class NewBook(BaseModel):
    title: Text
    author: Text
    # strict: without it, Pydantic would quietly turn "300" into 300
    pages: Annotated[int, Field(strict=True, ge=1)]


class Book(NewBook):
    id: int


class ApiError(Exception):
    def __init__(self, status, code, message, details=None):
        self.status, self.code, self.message, self.details = status, code, message, details


app = FastAPI(title="Books")

# No lock needed, because the handlers below are `async def`: they share one thread
# and never pause between checking the title and saving. If you write plain `def`,
# FastAPI runs them in several threads at once and you do need a lock.
books: dict[int, Book] = {}
next_id = 1


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/books")
async def list_books(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    everything = list(books.values())  # a dict keeps the order things were added
    return {"data": everything[offset : offset + limit], "total": len(everything)}


@app.post("/books", status_code=201)
async def create_book(new: NewBook, response: Response) -> Book:
    global next_id
    if any(book.title == new.title for book in books.values()):
        raise ApiError(409, "conflict", f'a book called "{new.title}" already exists')
    book = Book(id=next_id, **new.model_dump())
    books[book.id] = book
    next_id += 1
    response.headers["Location"] = f"/books/{book.id}"
    return book


@app.get("/books/{book_id}")
async def get_book(book_id: int) -> Book:
    if book_id not in books:
        raise ApiError(404, "not_found", "no such book")
    return books[book_id]


@app.delete("/books/{book_id}", status_code=204)
async def delete_book(book_id: int) -> None:
    if books.pop(book_id, None) is None:
        raise ApiError(404, "not_found", "no such book")


# ---- errors: replace FastAPI's own formats with ours -------------------------
def error_response(status, code, message, details=None):
    error = {"code": code, "message": message}
    if details:
        error["details"] = details
    return JSONResponse({"error": error}, status_code=status)


@app.exception_handler(ApiError)
async def on_api_error(request: Request, err: ApiError):
    return error_response(err.status, err.code, err.message, err.details)


@app.exception_handler(RequestValidationError)
async def on_invalid_input(request: Request, err: RequestValidationError):
    problems = err.errors()
    if any(p["type"] == "json_invalid" for p in problems):
        return error_response(400, "bad_request", "the body is not valid JSON")
    if any(p["loc"][0] != "body" for p in problems):  # a problem in the URL
        first = problems[0]
        return error_response(400, "bad_request", f"{first['loc'][-1]}: {first['msg']}")
    details = [{"field": str(p["loc"][-1]), "message": p["msg"]} for p in problems]
    return error_response(422, "validation_failed", "the book is not valid", details)


@app.exception_handler(HTTPException)
async def on_http_error(request: Request, err: HTTPException):
    code = {404: "not_found", 405: "method_not_allowed"}.get(err.status_code, "error")
    return error_response(err.status_code, code, str(err.detail))
