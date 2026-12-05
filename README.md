<div align="center">

<!-- ResQ-Scan Logo (Replace src with your logo path or URL) -->
<img src="./assets/resq-scan-logo.png" alt="ResQ-Scan Logo" width="220" />

<br>

<!-- Animated Typing Header -->
<a href="https://git.io/typing-svg">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=700&size=32&duration=3000&pause=1000&color=E74C3C&center=true&vCenter=true&width=700&lines=%F0%9F%9A%A8+ResQ-Scan;Gemini+Vision+Disaster+Triage;Smarter+Assessment.+Faster+Response." alt="Typing SVG" />
</a>

### AI-Powered Post-Disaster Damage Assessment and Relief Prioritization System

<p>
  <img src="https://img.shields.io/badge/Project-ResQ--Scan-0B5ED7?style=for-the-badge&logo=radar&logoColor=white" alt="Project">
  <img src="https://img.shields.io/badge/Vision%20AI-Gemini%20Vision-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini Vision AI">
  <img src="https://img.shields.io/badge/Team-Byte%20Us-212529?style=for-the-badge&logo=github&logoColor=white" alt="Team Byte Us">
  <img src="https://img.shields.io/badge/Event-SYNC%20AIdeathon-6C63FF?style=for-the-badge&logo=sparkles&logoColor=white" alt="AIdeathon">
</p>

<!-- Interactive Quick Navigation -->
<p>
  <a href="#-about-the-project">About</a> •
  <a href="#-problem-statement">Problem</a> •
  <a href="#-system-architecture--workflow">Architecture</a> •
  <a href="#-key-features">Features</a> •
  <a href="#-system-modules">Modules</a> •
  <a href="#-tech-stack--infrastructure">Tech Stack</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-team-byte-us">Team</a>
</p>

</div>

---

> [!IMPORTANT]
> **Built for Real-World Impact:** ResQ-Scan uses **Gemini Vision AI** to help Local Government Units (LGUs), DRRMOs, and MSWDOs turn raw post-disaster field photos and community reports into structured damage classifications, urgency scores, and prioritized relief plans.

---

## 🌍 About the Project

**ResQ-Scan** is an AI-powered disaster response decision-support system designed to help Local Government Units (LGUs), Disaster Risk Reduction and Management Offices (DRRMOs), Municipal Social Welfare and Development Offices (MSWDOs), and emergency response teams assess post-disaster situations and prioritize relief efforts.

By analyzing submitted disaster-related images with **Gemini Vision AI**, the platform helps identify potential infrastructure damage, assess urgency, detect duplicate submissions, flag questionable reports for review, and organize affected communities according to their reported needs.

---

## 🎯 Problem Statement

Following natural disasters, response teams often face critical operational bottlenecks:

| Challenge | Impact on Disaster Response | How ResQ-Scan Helps |
| :--- | :--- | :--- |
| **📥 Report Validation** | Difficulty collecting, sorting, and verifying incoming reports from affected communities | Centralizes submissions with structured metadata and a dedicated **Flagged Photos** review queue |
| **🏗️ Damage Visibility** | Slow identification of areas with severe structural or infrastructure damage | Uses **Gemini Vision AI** image classification to highlight potential damage from submitted photos |
| **⏱️ Urgency Triage** | Challenges determining which incidents and communities need immediate attention first | Generates **Urgency Scoring** to help responders prioritize severe situations |
| **📦 Relief Prioritization** | Limited relief resources must be allocated across multiple affected areas | Aggregates needs and severity into the **Barangay Needs Index** |
| **🔁 Duplicate Reports** | Overlapping or repeated submissions for the same event create noise | Applies **Image and Geospatial Matching** to spot potentially duplicated reports |

---

## ⚙️ System Architecture & Workflow

Explore how a disaster report moves through ResQ-Scan's **Gemini Vision AI** and geospatial pipeline *(Mermaid diagram renders interactively on GitHub)*:

```mermaid
flowchart LR
    A[📱 Field / Community Report<br/>Image + Location + Needs] --> B[☁️ Vercel Blob Storage]
    B --> C{🤖 Gemini Vision AI Pipeline}
    C --> D[📸 Image Classification<br/>Damage & Hazard Analysis]
    C --> E[🔍 Duplicate Detection<br/>Image + Geospatial Matching]
    D --> F[🚨 Urgency Scoring Engine]
    E -->|Verified Report| F
    E -->|Needs Review| G[⚠️ Flagged Photos Queue]
    F --> H[📊 Barangay Needs Index<br/>Relief Prioritization]
    H --> I[🖥️ Centralized Operations Dashboard]
    G --> I

    style A fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#fff
    style C fill:#1d4ed8,stroke:#60a5fa,stroke-width:2px,color:#fff
    style F fill:#7f1d1d,stroke:#f87171,stroke-width:2px,color:#fff
    style H fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#fff
    style I fill:#0B5ED7,stroke:#93c5fd,stroke-width:2px,color:#fff
