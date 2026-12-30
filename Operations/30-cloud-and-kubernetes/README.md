# 30. Cloud and Kubernetes

> The cloud is somebody else's computer, rented by the second. Kubernetes is a manager for many of them. You may need the first long before the second.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Where to run it](./01-where-to-run-it.md) | the choices, from easiest to hardest, and the bill |
| 02 | [Kubernetes, read slowly](./02-kubernetes-read-slowly.md) | what every line of a real configuration is for |
| 03 | [Networks, rights and code for servers](./03-networks-rights-and-code.md) | the parts of the cloud that interviews and outages are about |

> **Verification:** [`examples/shop.yaml`](./examples/shop.yaml) was checked against the official Kubernetes schemas with `kubeconform`: all 5 resources valid, and a planted typing mistake was refused. It
> was **not** run on a cluster. No cloud account was used for this topic.

---

[← Operations](../README.md) · **Next:** [01. Where to run it](./01-where-to-run-it.md) →
