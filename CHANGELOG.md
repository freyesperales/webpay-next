# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] — 2026-05-27

### Added
- `WebpayClient` for Transbank Webpay Plus with `create`, `commit`, `status`, `refund`, and `capture` methods.
- Typed errors: `WebpayApiError`, `WebpayValidationError`, `WebpayNetworkError`.
- Public sandbox credentials baked in for `environment: "integration"`.
- Next.js App Router adapter (`webpay-next/next`):
  - `createWebpayHandler` route handler factory.
  - `startPayment` Server Action helper.
  - `redirectToWebpay` / `buildRedirectHtml` for POST-form auto-submit.
- Working example under `examples/next-app/`.
