# Examples for topic 15

Needs Docker and Node 22 or newer.

```bash
docker compose up -d --wait     # MongoDB, only for your own computer
npm ci
npm run demo                    # create, read, change, delete, and what Mongoose sends
npm run traps                   # eight things that look right
docker compose exec db mongosh shop      # look around yourself: db.orders.find()
```

`docker compose down -v` removes the database and its data.
