# Third-party middleware (cors, morgan, helmet)

> "I have CORS switched on, so nobody else can use my API." Unfortunately not. Not at all, in fact.

## 1. `cors`

Your website runs at `shop.example`, your API at `api.example`. The browser says:

```
Access to fetch at 'https://api.example' from origin 'https://shop.example' has been blocked by CORS policy
```

A browser doesn't let a website read answers from **other** addresses. Otherwise, any page that you open could read your online banking in the background. With CORS, the server says who's an exception:

```js
import cors from 'cors';
app.use(cors({ origin: ['https://shop.example'], maxAge: 600 }));     // before login, and before the routes
```

### What it doesn't do

I sent a `POST` from `https://evil.example`, which isn't in the list:

```
HTTP/1.1 200 OK            ← no Access-Control-Allow-Origin
POST ran: 1                ← but the code has run!
```

CORS is a rule for **browsers**, about **reading**. It doesn't protect your server from `curl`, or from other programs. And some requests are carried out, and only the answer is hidden. The protection for your server is the [login](../../Security/19-authentication-and-authorization/).

### ⚠️ The line that you'll find on the internet

```js
app.use(cors({ origin: true, credentials: true }));       // ❌
```

"Then the error is gone." True. `origin: true` means: whoever asks is allowed. In my test:

```
Origin: https://evil.example
→ Access-Control-Allow-Origin: https://evil.example
→ Access-Control-Allow-Credentials: true
```

Together with cookies, **any website** can now read the data of your logged-in users. Depending on how your cookies are set (`SameSite`), the browser may still save you. Don't rely on it. Write down a list.

More, with a picture: [topic 20](../../Security/20-api-security/03-the-browsers-rules.md).

| Problem | Reason |
|---|---|
| works with `curl`, not in the browser | that's normal. Only browsers check |
| `OPTIONS` gives 401 or 404 | `cors()` must be before login and routes |
| the error only appears if something else is broken | your error answer has no CORS headers. `cors()` before everything |
| allowed origin with `/` at the end | wrong: `https://shop.example`, without a slash |

## 2. `helmet`

```js
import helmet from 'helmet';
app.use(helmet());
```

It sets a dozen headers that tell the browser to be careful: only HTTPS, don't guess types, don't show my page in a foreign frame. For an API that only sends JSON, most of them do little, but they cost nothing.

If you also send HTML pages: the strictest one, `Content-Security-Policy`, forbids scripts that are written directly in the page. If something stops working, **add an exception** for exactly this, and don't switch off everything.

## 3. `morgan`

```js
import morgan from 'morgan';
app.use(morgan('dev'));
```

```
GET /tasks 200 2.410 ms - 11
```

Nice while you're developing. On a server, I'd write [JSON lines](./03-application-level-middleware.md#2-a-log-that-you-can-use) instead, or use `pino-http`.

⚠️ `morgan` writes down the whole address:

```
"GET /reset?token=secret HTTP/1.1" 200
```

With that, everyone who can read your log can reset other people's passwords.

## 4. Others that you'll meet

| | For | Careful |
|---|---|---|
| `express-rate-limit` | "at most 100 per minute" | counts per process. With four processes, it's 400. Needs the right [`trust proxy`](./03-application-level-middleware.md). [Topic 20](../../Security/20-api-security/04-limits-and-abuse.md) |
| `compression` | smaller answers: 59 KB became 5 KB in my test | often nginx or the CDN does it already |
| `cookie-parser` | reading cookies | |
| `express-session` | staying logged in | ⚠️ its default store is only for development: it's in memory, and gone after each restart |
| `multer` | uploads | set limits |

Each one is somebody else's code that sees every request, with all passwords. [Two minutes of checking](../../npm/01-what-is-npm-yarn-pnpm.md) are well spent. And some you can write yourself in five lines.

## In your language

| | CORS | Headers |
|---|---|---|
| FastAPI | `CORSMiddleware` | `secure`, or by hand |
| Go | `rs/cors` | by hand, `unrolled/secure` |
| Spring | `@CrossOrigin`, better: globally in Spring Security | Spring Security does it by default |
| ASP.NET | `AddCors`, `UseCors` | `UseHsts`, the rest by hand |

The dangerous combination exists everywhere: "allow all origins" plus "with cookies".

## Cheat sheet

```
cors({ origin: ['https://…'] })     a list. Before login and routes
origin: true + credentials          never
CORS protects                       your users, not your server
helmet()                            one line, no disadvantage
morgan                              logs tokens in addresses
express-session                     needs a real store in production
```

---

[← 05. Included in Express](./05-built-in-middleware.md) · [11 index](./README.md) · **Next:** [07. Errors](./07-error-handling-middleware.md) →
