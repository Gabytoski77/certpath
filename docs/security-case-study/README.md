<p align="center">
  <img src="banner.svg" alt="Security case study: how I secured MyNextCert, a real, live website, protected in layers. No accounts, no cookies, no trackers." width="860">
</p>

<p align="center">
  <b>By Gabriel Rodriguez</b> · December 2026 · 4-minute read<br>
  <a href="https://mynextcert.com">Visit the live site</a> · <a href="../../README.md">See the project</a>
</p>

<p align="center">
  <a href="#why-i-built-it">Why</a> ·
  <a href="#the-architecture">Architecture</a> ·
  <a href="#threats-and-defenses">Threats</a> ·
  <a href="#every-change-takes-the-same-road">Pipeline</a> ·
  <a href="#testing-it-like-an-attacker">Testing</a> ·
  <a href="#what-i-learned">Lessons</a> ·
  <a href="#whats-next">Next</a>
</p>

---

**MyNextCert is a free study site Coast Guard IT members use to plan their next certification.** It has no logins and no database. I still secured it in layers, because I wanted to learn how security works on something real.

> [!NOTE]
> MyNextCert is not an official U.S. Coast Guard site.

## Why I built it

I was studying for several certifications while starting "A" School. Finding out which cert to take, where to study and how to pay for it was complicated, and I had to ask a lot of people.

I wanted the next students to have an easier time. So I put it all in one app: study guides, practice exams, which exams to take and how to pay for them.

### Why secure a site with no logins?

A site without passwords can still be flooded with traffic, tampered with or broken by a bad update. I had three goals:

- **Learn by doing.** I wanted to know which protections are worth having, and why they work.
- **Avoid surprises.** I didn't want a bug to show up later that I couldn't fix.
- **Be able to undo.** Every change should be easy to reverse.

## The architecture

There are two ways to reach the site: as a visitor, or as a change to the code. Each path has its own checks.

<p align="center">
  <img src="architecture.svg" alt="Architecture diagram. Visitors pass through Cloudflare (web application firewall, rate limiting, bot protection, forced HTTPS and DNSSEC) to the static site on GitHub Pages, and their browser runs only approved scripts. Changes go from a branch through automatic checks, my approval and a second run of every check before they are published. A live site check and an OWASP ZAP scan follow." width="860">
</p>

## Threats and defenses

| What could go wrong | How I reduce the risk |
|:---|:---|
| **User data is stolen** | There are no accounts, cookies or analytics. Study progress stays in the visitor's own browser. |
| **Common web attacks** | Cloudflare's web application firewall filters requests before they reach the site. |
| **Floods of traffic or bots** | Rate limiting and bot protection slow down or stop them. |
| **Someone reads or changes traffic on the way** | HTTPS is forced, so the connection is encrypted. |
| **Fake DNS answers send visitors to another site** | DNSSEC signs the site's DNS records, so forged answers can be detected. |
| **A malicious script gets into the page** | A Content Security Policy tells the browser which scripts may run. [Tests](../../tests/test_security.py) confirm that injected ones are blocked. |
| **An outside library is compromised** | The site loads nothing from outside servers. Its [libraries](../../vendor) and [fonts](../../fonts) are served from the site itself. |
| **A password or key leaks in the code** | [Every change is scanned](../../.github/workflows/ci.yml) for secrets, including the project's history. |
| **A bad update breaks the site** | Every check must pass before a change goes live, and a change can be reverted. |

### The choice that mattered most

> **Data I never collect can't be stolen from me.**

I left out accounts, cookies and analytics for privacy, safety and simplicity. It also makes the site easier for people to start using.

## Every change takes the same road

In November 2026 I added a CI/CD pipeline, a set of automatic checks that every change must pass. Without it, I would have to check everything by hand, every time.

1. **Branch.** A change starts on a separate branch, never on the live site.
2. **Check.** [Automatic checks](../../.github/workflows/ci.yml) look for leaked secrets, risky code, broken pages and accessibility problems.
3. **Approve.** I decide whether the change goes in. A failing check blocks it.
4. **Publish.** [The checks run again](../../.github/workflows/deploy.yml), and only the public files are published.
5. **Verify.** [After the update](../../.github/workflows/post-deploy.yml), a check confirms that the live site is correct, and OWASP ZAP scans it for security issues.

## Testing it like an attacker

In December 2026, a copy of the site was [attacked on purpose](https://github.com/Gabytoski77/certpath/pull/131) with damaged backup files, hostile links and code typed into search.

| Result | What happened |
|:---|:---|
| **What held** | None of the injected code ran. |
| **What broke** | Damaged progress data could make the Code Lab page go blank. |
| **What changed** | The bug was fixed, and an automatic test now checks for it. |

## How I worked with AI

I built MyNextCert with Claude Code. I decided what went into the site and what came out, turned on the Cloudflare protections myself, and approved the changes. The pipeline checked the work.

## What I learned

What surprised me most was how much attention to detail everything needs. Small steps matter to the big picture, and one little change can have a large impact. That is why I want every change to go through the same checks.

## What's next

- **Now:** keep adding certifications to the site.
- **The bigger goal:** grow MyNextCert into a full application that people in every military branch can use.

---

<p align="center">
  <a href="https://mynextcert.com"><b>Visit MyNextCert</b></a> · <a href="https://github.com/Gabytoski77">More of my work</a>
</p>

<p align="center">
  <sub>© 2026 Gabriel Rodriguez. Not affiliated with or endorsed by the U.S. Coast Guard, Cloudflare, GitHub or OWASP.</sub>
</p>
