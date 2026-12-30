-- The database knows the rules, too. It's the last line of defence.
DROP TABLE IF EXISTS loans, books, members;

CREATE TABLE books (
  id     int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title  text NOT NULL,
  copies int  NOT NULL CHECK (copies >= 0)          -- how many are on the shelf right now
);

CREATE TABLE members (
  id            int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          text NOT NULL,
  internal_note text                                -- must never leave the house
);

CREATE TABLE loans (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book_id     int  NOT NULL REFERENCES books,
  member_id   int  NOT NULL REFERENCES members,
  due_on      date NOT NULL,
  returned_at timestamptz
);
CREATE UNIQUE INDEX one_open_loan ON loans (book_id, member_id) WHERE returned_at IS NULL;
