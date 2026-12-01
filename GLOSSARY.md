# Command Code Plugin

Vocabulary for an OpenCode plugin that configures Command Code accounts and surfaces their quota and usage.

## Language

**Command Code**:
The upstream AI service (commandcode.ai) that authenticates an account and meters model usage against a plan.
_Avoid_: CC, commandcode provider

**Account**:
A Command Code identity with its own credential, subscription, and quota. One OpenCode installation may hold several.
_Avoid_: user, profile, org

**Default account**:
The account used by the provider and shown first in the dashboard unless another is selected.
_Avoid_: primary account, active account

**Credential**:
The secret that proves an account's identity — currently an API key.
_Avoid_: token, password, login

**Plan**:
The subscription tier (for example GOAT) that defines the account's quota windows and the models it may call.
_Avoid_: subscription, tier, membership

**Quota window**:
A metered interval with its own spend cap and reset time: a rolling five-hour window, a weekly window, and a monthly plan allowance.
_Avoid_: limit, budget, bucket

**Usage snapshot**:
A point-in-time reading of one account's quota windows plus request, success-rate, spend, and token totals.
_Avoid_: stats, metrics, report

**Plan model**:
A model that the account's plan is allowed to call. The provider and the model table show only these.
_Avoid_: available model, catalog entry

**Plan rank**:
The ordering of plans by model access, used to decide whether a model's minimum plan is reachable.
_Avoid_: tier level, plan weight

**Model catalog**:
The full set of models Command Code offers, with context window, pricing, capabilities, and minimum plan. It is larger than the set an individual account can call.
_Avoid_: model list, models.json

**Model score**:
The published Intelligence and Coding indices for a model, on a 0–100 scale. Coverage is partial; a missing score is not an error.
_Avoid_: rating, benchmark, quality

**Model allowance**:
The monthly US-dollar credit a single model can draw from its plan's shared pool. It is not extra credit on top of the quota.
_Avoid_: model quota, model budget, free credit

## Open questions

- Whether removing an account's integration also revokes its stored credential.
- Whether purchased or free credits unlock models beyond the plan's minimum-plan set.
