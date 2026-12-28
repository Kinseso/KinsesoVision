# Camera interoperability review • 28 December 2026

## Scope and design decision

Start with a Multi-CH 1080p unit advertising GPLUSPR. This describes a Wi-Fi name prefix, not a model, chipset or firmware identity. The operator's guide indicates AVI, front, left and right views and an optional rear connection. Treat the guide as a setup lead. No physical observation or vendor certification. No credentials belong in Kinseso.

The iPhone listing describes direct Wi-Fi media access for compatible recorders and action cameras. The Android listing names Novatek and MStar solutions, live preview, settings, photo and recording controls, online playback, downloads and editing. A family name does not identify a compatible API. The Viidure FAQ describes one active Wi-Fi link, card-first recording and a phone-mediated path to Google Drive. The features page describes Baidu integration, AR and plate effects, GPS tracks, overlays and time-range downloads. Cloud workflows can vary by platform, region, membership and device. No equivalence claim.

Novatek identifies digital imaging controllers for dashcam use. MediaTek documents the MStar merger agreement. Neither company page supplies a licensed protocol for this unit. No public integration contract, authorised live stream address or documented control SDK for GPLUSPR was found in this review. No inference of RTSP, ONVIF, USB webcam support, chipset or direct cloud access. Ask the seller for exact model, board, firmware, codec and official SDK rights. Ask the software partner for permitted export methods, authentication, pairing, per-channel controls, limits, redistribution and test hardware. Keep direct controls unavailable until authorised and proven.

## Supported boundary for the next release

Use owner-selected exported files or removable media. Use card imports independently. Do not link to or require another camera app. Stay parked, keep original media and restore internet before using the Vault. Restrict the local review to a bounded set. In-memory results must not create account records, send telemetry, expose names in exports or imply capture authenticity. An export may be transcoded. Its digest covers that exact file only. Distinguish local checks, queued files, server verification and independent recovery. Use existing login, explicit consent, workspace and capacity rules, part-resume mechanism and expiry. Keep previews, AI outputs and derivative frames distinct from evidence. Keep billing and retention unchanged.

## Sources reviewed

- https://www.viidure.com/ and https://www.viidure.com/download
- https://www.viidure.com/features and https://www.viidure.com/faq
- https://www.viidure.com/privacy and https://www.viidure.com/terms
- https://apps.apple.com/gb/app/viidure/id1489090807
- https://play.google.com/store/apps/details?id=com.vidure.app
- https://www.novatek.com.tw/en-global/Product/product/Index/product_1
- https://www.mediatek.com/press-room/mediatek-inc-and-mstar-semiconductor-inc-announce-merger-agreement
- https://developer.mozilla.org/en-US/docs/Web/API/File
- https://support.apple.com/en-gb/guide/iphone/iphf28f17237/ios

## W6 family evidence and limits

The [FCC filing index](https://fccid.io/2BD3N-W6) names Shenzhen Jusheng Times Technology Co., Ltd. The [applicant declaration](https://fccid.io/2BD3N-W6/Letter/Declaration-Letter-of-Model-Difference-8574093) groups W6, W6N and W6S. Page 6 of [the WLAN report](https://fccid.io/2BD3N-W6/Test-Report/LCSC06125007EA-2-4G-WLAN-8574098) identifies the W6 test sample as JS-W6-6248-WIFI-V1, software V0.1, 2.4 GHz 802.11b/g/n. W6N and W6S were listed as additional models. The [filed manual](https://fccid.io/2BD3N-W6/User-Manual/User-manual-8574107) matches the GPLUSPR prefix, 3.16-inch display, AVI/MJPG and up-to-64 GB TF storage. The two supplied Manuals+ URLs were access-limited. Use the filed exhibits.

Page 6 of [internal photographs](https://fccid.io/2BD3N-W6/Internal-Photos/Internal-Photos-8574096) shows a GPCV6248A marking. [Generalplus](https://www.generalplus.com/GPCV6248A-tjBKV-phLVZJQ3LN5007SVpnSNproduct_detail) lists 1080p MJPEG, Wi-Fi and USB controller features. This is a promising lead for this filing alone. Chip capability does not determine device firmware features. The SDK, wire protocol, live and storage services and distribution permission for a specific production unit remain unverified. Ask the OEM and [Generalplus applications engineers](https://www.generalplus.com/1LVlangLNj9SVl7SNservice_n_support_f) about authorised integration. No firmware installation, probing, embedded defaults or automated network requests to cameras. Compare only exterior markings and user-accessible version information. Do not open the enclosure.

Camera route controls have no third-party app dependency. SecureStream uses the platform's permission-based camera API. Review uses owner-selected originals and optional, separate derivatives. Silent AVI excerpts rebuild a bounded RIFF container for marked MJPEG frames. A derived copy can contain sensitive image data and must never replace the original. A future direct wireless adapter must explicitly negotiate permitted functions per authenticated device, fail closed for unknown firmware, require separate consent for writes and pass the complete physical acceptance run.
