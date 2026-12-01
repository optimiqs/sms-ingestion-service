# Design notes

Replace each prompt in italics with your own notes. Short and clear beats long.

## Context

_In two or three sentences, in your own words: what does this service do, and for whom?_

## Architecture

_How a webhook travels from the provider to the database, and how a status change reaches clinic staff. A diagram is welcome._

## NATS subjects

_Every subject either server uses._

| Subject | Publisher | Subscriber | Payload |
| -- | -- | -- | -- |

## Event processing and status rules

_How you make sure each event is processed once, how you handle events that arrive out of order, how retries and dead letters work, and what happens to an event for an unknown clinic number._

## Data model

_Each table, what it stores, and the keys and constraints that keep the data correct._

## Security

_Signature and timestamp checks, API keys, how one organisation is kept from seeing another's data, NATS permissions, and what never appears in logs._

## How I checked it works

_For each requirement, how you proved it: a test, a simulator scenario, a Postman request, or a log or metric._

## Changes to the starter code

_What you changed in the code you were given, and why._

## Open questions and assumptions

_Anything you were unsure about, and the choice you made._

## Known gaps

_Anything not finished, or any risk you know about._

## Decision log

| Date | Decision | Why |
| -- | -- | -- |
