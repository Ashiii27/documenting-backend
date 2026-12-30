# 01. Where to Run It

> Choose the option that leaves you the most time for your product.

> **Verification:** a comparison from general knowledge and the providers' documentation. Prices change, so there are none here.

## The ladder

From least work to most:

| | You bring | They look after | Examples |
|---|---|---|---|
| **Platform** | code or an image | nearly everything | Render, Railway, Fly.io, Heroku |
| **Functions** | one function | everything, and it costs nothing while idle | AWS Lambda, Cloudflare Workers |
| **Containers without servers** | an image | machines, scaling | Google Cloud Run, AWS Fargate, Azure Container Apps |
| **Kubernetes** | images and a lot of YAML | the machines, partly | GKE, EKS, AKS |
| **Virtual machines** | everything | the hardware | EC2, a VPS from Hetzner or DigitalOcean |

**For a first product: a platform, or containers without servers, plus a managed database.** One developer can look after that beside their real work.

A single VPS with Docker Compose is also honest and cheap, if you can live with some downtime and will really install the updates.

### Functions: good and bad

Wonderful for small jobs, webhooks and traffic that comes in bursts. But:

- **Cold starts.** The first call after a pause takes longer, from a tenth of a second to several seconds, depending on the language.
- **Database connections.** A thousand functions at once open a thousand connections. Put a [pooler](../../Database/22-databases-in-depth/04-connection-pools.md) in between.
- **Time limits.** On Lambda, 15 minutes.
- **Nothing stays.** Memory and files may be gone at the next call.
- With steady, heavy traffic, they cost more than a server.

## Rent the database

Run your own API, by all means. Let someone else run PostgreSQL. Backups, updates, failover and disk space are a job of their own, and mistakes there can't be undone.

Then check the parts that remain **yours**: are backups on? how long are they kept? **have you restored one?**

## The words

| Word | Meaning |
|---|---|
| **Region** | a place, such as Frankfurt. Choose one near your users, and one that privacy law allows |
| **Availability zone** | separate data centres within a region. Use at least two |
| **Object storage** | files by name: S3 |
| **Load balancer** | spreads requests over servers, and usually handles HTTPS |
| **Autoscaling** | adds and removes servers according to load |
| **Managed** | they do the maintenance |

The big three use different names for nearly the same things:

| | AWS | Google Cloud | Azure |
|---|---|---|---|
| Files | S3 | Cloud Storage | Blob Storage |
| Machines | EC2 | Compute Engine | Virtual Machines |
| Containers | Fargate, ECS | Cloud Run | Container Apps |
| Functions | Lambda | Cloud Run functions | Functions |
| PostgreSQL | RDS, Aurora | Cloud SQL, AlloyDB | Database for PostgreSQL |
| Queue | SQS | Pub/Sub, Cloud Tasks | Service Bus |
| Rights | IAM | IAM | Entra ID, RBAC |

Learn one of them well. The others are then a matter of translation.

## Scaling

**Up** means a bigger machine. It's simple, and goes much further than people think. **Out** means more machines, and that only works if your app is **stateless**: any server can answer any request. So:

- sessions in Redis or the database, not in memory
- files in object storage, not on disk
- schedules that run once, not once per server

What stops you in the end is nearly always **the database**, because you can't just add more of them. Twenty servers with 20 connections each are 400 connections.

Autoscaling needs a minute or more to react. It helps with the evening peak, not with the moment your product is on television. For that, scale up **beforehand**.

## The bill

Famous surprises:

- **Data leaving the cloud** costs money, and so does traffic between zones. Coming in is free.
- **Forgotten things:** test servers, old disks, unused addresses.
- **Logs and metrics.**
- **Something in a loop**, such as a function that writes a file which starts the function.
- **NAT gateways**, charged by the hour and by the gigabyte.

**On day one, set a budget alert.** On most clouds it only warns you, and doesn't stop anything. Label everything with its owner and purpose. Switch off test environments at night.

If you're learning: use the free tiers, set the alert, and delete everything when you're done.

## Will I be locked in?

Somewhat. Your code in a container, PostgreSQL and S3-style storage can move. A design built on ten special services can't. That may still be a fair trade, because moving is rare, and avoiding every special service costs you work **every** day.

## Cheat sheet

```
start              platform or serverless containers + a managed database
functions          bursts and small jobs; watch connections and cold starts
stateless          sessions, files and schedules outside the server
zones              at least two
limit              usually the database
first day          budget alert, two-factor login, no daily work as root
```

---

[30 index](./README.md) · **Next:** [02. Kubernetes, read slowly](./02-kubernetes-read-slowly.md) →
