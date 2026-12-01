# Security

## Reporting a vulnerability

Report a vulnerability privately, not in a public issue: on this repository's **Security** tab,
choose **Report a vulnerability**, or email security@cluvio.com.

Say what an attacker can do, and include the steps or code that show it. We reply where you
reported it, and publish an advisory with the fix once there is one.

## What is in scope

These apps are examples, built to be copied. A flaw in how they sign or hand over a sharing secret
is likely to be copied with them, so it is the most useful kind of report, for example:

- a way for one partner to see another partner's rows, such as a request value that reaches
  `fixed_parameters` instead of the partner from the app's own session;
- the Embed Secret reaching the browser, a log or a response;
- a sharing secret posted to an origin other than the dashboards host, or a message accepted from
  a window other than the dashboard's iframe.

Some things are by design:

- **Signing in needs no password.** Anyone can pick any partner: it is a demo of what each partner
  sees, not of authentication. An app you build from these replaces the sign-in with your own.
- **The viewer can read their sharing secret.** It is in the iframe's URL and in the messages to it,
  and its claims are readable without the Embed Secret. What it allows is limited where the server
  signs it: short expiry, `fixed_parameters`, `hidden_reports`.

Reports about [`@cluvio/embed`](https://github.com/cluvio/cluvio-embed) are in scope too, here or in its own repository. A vulnerability in Cluvio
itself can be reported the same way.
