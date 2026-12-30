# 03. Networks, Rights and Code for Servers

> Most cloud break-ins need no hacking. A door was open, or a key opened too many of them.

> **Verification:** this note explains ideas. The configuration snippets show the form and weren't run.

## A network of your own

A **VPC** is a private network in the cloud. A normal arrangement has two parts:

```mermaid
flowchart LR
  net["the internet"] --> lb
  subgraph pub["public part"]
    lb["load balancer"]
  end
  subgraph priv["private part: no address on the internet"]
    direction LR
    app["your servers"] --> db[("database<br/>Redis")]
  end
  lb --> app
```

**The database must never be reachable from the internet.** Not even with a good password, and not even "for a moment". Open databases are found within hours.

How do you get in yourself? Through the cloud's own tunnel (such as AWS Session Manager), a VPN, or Tailscale. All of them know who you are and keep a record.

**Security groups** are firewalls around each part. Let them refer to each other: "the database accepts connections **from the API servers**", not from a list of addresses.

| Range | Means |
|---|---|
| `0.0.0.0/0` | everyone on earth |
| `10.0.0.0/16` | 65,536 private addresses |
| `10.0.1.0/24` | 256 of them |

Private servers that need to reach out, for example to a payment provider, go through a **NAT gateway**. It costs more than you'd expect.

## Rights (IAM)

Every person and every program has an identity, with a list of what it may do:

```json
{
  "Effect": "Allow",
  "Action": ["s3:GetObject", "s3:PutObject"],
  "Resource": "arn:aws:s3:::shop-uploads/*"
}
```

Read and write files, in one bucket. Compare that with `"Action": "*", "Resource": "*"`, which "fixes" every permission error, and hands over your whole company when one key leaks.

- **Programs get a role, not a key.** The cloud gives them short-lived keys by itself.
- **People log in once** with their work account and two-factor, and get temporary rights.
- **The root account** gets a very long password and two-factor, and is then left alone.
- **Separate accounts** for test and production. Then a mistake in one can't reach the other.
- **Turn on the audit log** (CloudTrail on AWS), so you can see who did what.

And check that your storage buckets aren't public. That one mistake has filled the news for ten years.

## Servers as code

Clicking through a website works once. After a year, nobody knows why that setting is there, and nobody could build it again.

With **infrastructure as code**, you write it down:

```hcl
resource "aws_s3_bucket" "uploads" {
  bucket = "shop-uploads"
}
```

```bash
terraform plan      # shows what would change
terraform apply     # does it
```

It lives in Git, gets reviewed, and can be built again for a test environment. Terraform and its open-source branch OpenTofu are the most common. Pulumi does the same with ordinary programming languages, and each cloud has its own.

What to know before your first `apply`:

- **Read the plan.** Look for `destroy` and `must be replaced`. Changing some settings of a database means **delete it and make a new one**.
- **The state file** is its memory of what exists. Keep it in shared storage with a lock, not on a laptop. It can contain secrets.
- **Don't also change things by hand.** The next `apply` will undo it. That difference is called **drift**.
- **Protect what can't be replaced:** `prevent_destroy`, and delete protection on the database.

## If a whole region fails

It happens every few years. Your choices, from cheap to expensive:

| Plan | Back within | Data lost |
|---|---|---|
| Backups in another region | hours | since the last backup |
| A small copy that's running | minutes to an hour | seconds to minutes |
| Two full regions at once | about nothing | about nothing, but conflicts to solve |

Most companies need the first, and have never tested it. **Test it.**

Backups should also be in a **different account**, where your normal keys can't delete them. Attackers who want a ransom go for the backups first.

## What interviewers ask

- *"How does a request get from the browser to your database?"* DNS → CDN → load balancer (HTTPS ends here) → a server in the private part → a pool → the database. Say what happens if each one fails.
- *"How would you give a server access to S3?"* A role. Never keys in a file.
- *"Public and private subnet, what's the difference?"* Whether there's a route to the internet gateway.
- *"Security group or network ACL?"* The first is around a machine and remembers connections. The second is around a subnet and doesn't.

## Cheat sheet

```
public         only the load balancer
database       private, always
rules          refer to groups, not addresses
programs       roles      people   single login + two-factor      root   locked away
rights         one action, one resource; never * and *
as code        read the plan; look for "destroy"
backups        another region, another account, and restored at least once
```

---

[← 02. Kubernetes, read slowly](./02-kubernetes-read-slowly.md) · [30 index](./README.md)
