<div align="center">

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

<!-- Quick Navigation Bar -->
<p>
  <a href="#-about-the-project">About</a> •
  <a href="#-system-architecture--workflow">Architecture</a> •
  <a href="#-interactive-feature-explorer">Features</a> •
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

**ResQ-Scan** is an AI-powered disaster response decision-support platform designed to help Local Government Units (LGUs), Disaster Risk Reduction and Management Offices (DRRMOs), Municipal Social Welfare and Development Offices (MSWDOs), and emergency response teams assess post-disaster situations and prioritize relief efforts.

By analyzing submitted disaster-related images with **Gemini Vision AI**, the platform classifies potential infrastructure damage, evaluates incident urgency, flags questionable submissions, and organizes affected communities according to their reported needs.

<details>
<summary><b>🎯 Click to view the Core Challenges ResQ-Scan Solves</b></summary>
<br>

Following typhoons, earthquakes, or floods, emergency response teams frequently struggle with:
- 📥 **Information Overload:** Collecting, validating, and sorting unorganized reports from affected communities.
- 🏗️ **Blind Spots in Damage Severity:** Rapidly identifying which areas suffered critical infrastructure collapse.
- ⏱️ **Triage Bottlenecks:** Determining which barangays require immediate life-saving intervention vs. secondary relief.
- 📦 **Resource Allocation:** Distributing limited relief goods, medical teams, and rescue equipment efficiently.
- 🔁 **Report Redundancy:** Filtering out duplicate or overlapping distress reports submitted by multiple witnesses for the same incident.

</details>

---

## ⚙️ System Architecture & Workflow

Explore how a raw disaster report moves through ResQ-Scan's **Gemini Vision AI** and geospatial pipeline *(Diagram is interactive—pan and zoom directly on GitHub)*:

```mermaid
flowchart TD
    A[📱 Field / Community Report<br/>Image + Location + Needs] --> B[☁️ Vercel Blob Storage]
    B --> C{🤖 Gemini Vision AI Pipeline}
    C --> D[📸 Multimodal Image Classification<br/>Structural & Hazard Categorization]
    C --> E[🔍 Duplicate & Anomaly Check<br/>Image + Geospatial Matching]
    D --> F[🚨 Urgency Scoring Engine]
    E -->|Verified Report| F
    E -->|Flagged / Low Confidence| G[⚠️ Flagged Photos Queue]
    F --> H[📊 Barangay Needs Index<br/>Aggregated Priority Ranking]
    H --> I[🖥️ Centralized LGU / DRRMO<br/>Operations Dashboard]
    G --> I

    style A fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#fff
    style C fill:#1d4ed8,stroke:#60a5fa,stroke-width:2px,color:#fff
    style F fill:#7f1d1d,stroke:#f87171,stroke-width:2px,color:#fff
    style H fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#fff
    style I fill:#0B5ED7,stroke:#93c5fd,stroke-width:2px,color:#fff
