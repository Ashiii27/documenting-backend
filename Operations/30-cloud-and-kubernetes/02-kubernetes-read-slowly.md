# 02. Kubernetes, Read Slowly

> You tell it what you want. It compares that with what it has, and keeps correcting the difference, day and night.

> **Verification:** [`examples/shop.yaml`](./examples/shop.yaml) is valid according to the official schemas (`kubeconform -strict`). It wasn't run on a cluster.

## The idea

You don't say "start three servers". You say "**there shall be three**". If one dies, there are two, so Kubernetes starts another. Nobody has to be awake.

| Thing | What it is |
|---|---|
| **Pod** | one running copy of your app: usually one container |
| **Deployment** | "there shall be 3 of these, version X" |
| **Service** | one fixed name and address for all the copies |
| **Ingress / Gateway** | the door to the outside, with HTTPS |
| **ConfigMap, Secret** | settings |
| **Node** | a machine |
| **Namespace** | a folder that keeps things apart |

```mermaid
flowchart LR
  u["visitors"] --> i["Ingress<br/>the door, HTTPS"] --> s["Service<br/>one fixed address"]
  s --> p1["Pod<br/>on node 1"] & p2["Pod<br/>on node 2"] & p3["Pod<br/>on node 3"]
  p1 & p2 & p3 -.- d["Deployment<br/>there shall be 3"]
```

## The lines that matter

The full file is [`shop.yaml`](./examples/shop.yaml). The numbers below are in its comments.

**1. New first, then old**

```yaml
rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
```

The same as in [topic 28](../28-docker-cicd-deployment/02-deploying-while-people-use-it.md): start one new, wait until it's ready, stop one old.

**2. Time to finish**

```yaml
terminationGracePeriodSeconds: 30
```

After `SIGTERM`, your app has 30 seconds. Kubernetes tells the pod to stop and tells the network about it **at the same time**, and the network is a little slower. So keep on answering for a few seconds. That's the `DRAIN_MS` setting: 5 seconds, more than the 4 the readiness check needs to notice.

**3. Not all on one machine**

Without `topologySpreadConstraints`, all three copies may end up on the same node. When it goes, everything goes.

**4. An exact version**

With `latest`, you can't tell what's running, and you can't go back.

**5. What it needs, and its limit**

```yaml
requests: { cpu: 100m, memory: 128Mi }
limits: { memory: 256Mi }
```

- **Requests** are used to find a place. If you leave them out, too much gets packed onto one machine.
- Over the **memory** limit, it's killed at once (`OOMKilled`).
- Over a **CPU** limit, it's only slowed down, which is hard to notice: everything works, but strangely slowly. That's why many teams set no CPU limit.

`100m` is a tenth of a processor core.

**6–8. Three questions**

| Check | Question | If not |
|---|---|---|
| startup | have you finished starting? | wait, up to 60 s here |
| readiness | can you take traffic? | no traffic for now |
| liveness | are you stuck? | **restart** |

**Liveness never checks the database.** Otherwise one slow minute of the database restarts all your servers.
[Topic 25](../../Production/25-reliability/05-how-reliable-is-enough.md) has more on this.

**The rest:** the `PodDisruptionBudget` keeps two running while machines are being replaced. The `HorizontalPodAutoscaler` adds copies when the processor is busy. The `securityContext` removes rights the app doesn't need.

## When something's wrong

| You see | Usually | Look with |
|---|---|---|
| `ImagePullBackOff` | wrong name, or no access | `kubectl describe pod` |
| `CrashLoopBackOff` | the app stops right after starting | `kubectl logs --previous` |
| `Pending` | no machine has room | `kubectl describe pod` |
| `OOMKilled` | too much memory | `kubectl describe pod` |
| Running, but no answer | not ready, or the labels don't match | `kubectl get endpointslices` |

`describe` first, then `logs`. The events at the bottom of `describe` nearly always tell you.

The last row is the classic. A Service finds its pods **by label**. One letter off, and it finds none, without any error.

```bash
kubectl rollout status deployment/shop
kubectl rollout undo deployment/shop       # back to the previous version
```

## Things that surprise people

- **A Secret isn't encrypted.** It's only written in Base64. Anyone who may read it can read it. Turn on encryption, limit who has access, or use an external secret manager.
- **Changing a ConfigMap restarts nothing.** The pods keep the old values until they're replaced.
- **Everything can talk to everything**, until you add network policies.
- **Databases can run in it**, but that's for experts. Use a managed one.
- **YAML by hand becomes copies of copies.** Helm and Kustomize help. With **GitOps** (Argo CD, Flux), the cluster follows what's in Git, so a change is a pull request.

## Do you need it?

Yes, if you have many services, several teams, and people who can look after it.

For one API and a database, no. You'd spend your weeks on the tool. Cloud Run or a platform gives you most of what's in this file, with a fraction of the settings.

Do **learn** it, though. Many companies use it, and the ideas in it are the same everywhere: desired state, readiness, rolling updates, limits.

## Practice

Install [kind](https://kind.sigs.k8s.io/), which runs a cluster inside Docker. Build the image from
[topic 28](../28-docker-cicd-deployment/examples/Dockerfile), load it with `kind load docker-image`, and change the image name in `shop.yaml`. Create the secret it asks for. Then:

1. Delete a pod, and watch what happens.
2. Deploy a version that never becomes ready. Do your users notice?
3. Misspell the label in the Service. How do you find out?

## Cheat sheet

```
desired state      you say what; it keeps correcting
deploy             maxUnavailable 0, maxSurge 1
stop               SIGTERM → keep answering a few seconds → finish → exit within 30 s
requests           always       limits   memory yes, CPU with care
liveness           never the database
trouble            describe → events → logs --previous → labels
```

---

[← 01. Where to run it](./01-where-to-run-it.md) · [30 index](./README.md) · **Next:** [03. Networks, rights and code for servers](./03-networks-rights-and-code.md) →
