# PAWPON🐾
### A Web-Based Pet Adoption and Welfare Platform with AI-Assisted Matchmaking and Analytics

**Developed by Team Honeygold | Academic Year 2026–2027**

PAWPON is a web-based pet adoption and welfare management platform designed to strengthen the connection between prospective adopters and animal welfare organizations. It provides a centralized environment for managing pet adoption, coordinating donations, monitoring animal welfare, and facilitating communication between adopters and partner organizations.

Beyond traditional pet listings, PawPon incorporates AI-assisted matchmaking to help recommend pets based on adopter preferences and pet characteristics. The platform also supports the adoption journey beyond approval through application tracking, interview coordination, and post-adoption welfare updates.

---

## 🐾 About the Project

Pet adoption involves more than simply finding an available animal. It requires responsible matching, proper application screening, coordination between adopters and animal welfare organizations, and continued attention to the animal's well-being.

PAWSsion addresses these needs through an integrated platform that brings together adoption management, donation coordination, intelligent pet recommendations, and post-adoption monitoring.

The system is designed around three primary user roles:

- **Adopters** – Individuals looking to adopt pets, contribute donations, and monitor their adopted pets' welfare.
- **Partner Organizations** – Animal welfare groups responsible for managing pet listings, reviewing adoption applications, coordinating donations, and monitoring adopted animals.
- **Administrators** – System administrators responsible for overseeing accounts, partner organizations, feedback, platform activities, and system management.

## ✨ Core Features

### 1. AI-Assisted Pet Matchmaking
Helps prospective adopters discover pets that align with their preferences and the characteristics of available animals.

### 2. Pet Adoption Management
Provides an organized adoption process for both adopters and partner organizations.

### 3. Donation Management
Facilitates donation coordination between adopters, donors, and partner organizations.

### 4. Post-Adoption Welfare Monitoring (Kamustahan)
Supports continued communication between adopters and organizations after an animal has been adopted.

### 5. Analytics and Dashboard
Provides role-specific dashboards and management insights.

### 6. Notification and Communication
Keeps users informed about relevant activities and changes throughout the platform.

### 7. Account and Organization Management
Provides administrative tools for managing platform users and partner organizations.

### 8. Security and Validation
Incorporates security-related measures and input validation throughout the application.

---

## 🧰 Technology Stack

| Category | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| CSS Framework | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | MariaDB / MySQL |
| AI & Matchmaking | Python, Flask, Sentence Transformers |
| File Handling | Multer |
| Email Services | Nodemailer |
| Development Tools | Visual Studio Code, XAMPP, Postman |
| Version Control | Git, GitHub |

---

## 🏗️ System Architecture

PAWSsion uses a multi-component architecture that separates the user interface, application backend, database, and AI-assisted matchmaking service.

**Application Flow:**

1. **Frontend** – Provides the interfaces for adopters, partner organizations, and administrators.
2. **Backend** – Handles application requests, authentication, business logic, and communication with the database.
3. **Database** – Stores account information, pet records, adoption applications, donations, notifications, and welfare updates.
4. **Cloud Storage** - Uses Cloudinary to upload, store, and manage pet images and other supported image assets, with their corresponding URLs saved in the database.
5. **Matchmaking Service** – Processes pet recommendation requests through a separate Python-based API.
6. **Deployment** - Uses Railway to host and deploy the application's backend services.

---

## 📁 Project Modules

| Module | Description |
|---|---|
| User / Adopter | Pet discovery, matchmaking, adoption applications, donations, and welfare updates |
| Organization | Pet management, adoption processing, donation management, and post-adoption monitoring |
| Administrator | Account management, organization oversight, feedback, activity logs, and system administration |
| Matchmaking API | AI-assisted pet recommendation and matching logic |

---

## ⚙️ Installation and Setup

### Prerequisites

Ensure that the following tools are installed:

- [Node.js and npm](https://nodejs.org/)
- [Python](https://www.python.org/)
- [XAMPP](https://www.apachefriends.org/)
- [Git](https://git-scm.com/)
- A code editor such as Visual Studio Code

### 1. Clone the Repository

```bash
git clone https://github.com//PAWSsion-Pet-Adoption-and-Welfare-System.git
```

Navigate into the project directory:

```bash
cd PAWSsion-Pet-Adoption-and-Welfare-System
```

### 2. Set Up the Database

### 3. Install Node.js Dependencies

### 4. Set Up the Python Matchmaking API

### 5. Start the Matchmaking API

### 6. Start the Main Application Backend

### 7. Access the Application
**Important:** The database, backend, and matchmaking API must be configured and running correctly for their respective features to work.

---

## 🔐 Configuration and Security Notes

- Do not commit `.env` files, database passwords, email credentials, or private configuration values.
- Use environment variables for sensitive application settings.
- Do not use development or demonstration account credentials in production.
- Import the appropriate database schema before running the application.
- Configure email services and other external integrations using your own authorized credentials.

---

## 🎯 Project Objectives

PAWSsion aims to:

- Make pet adoption more accessible and organized.
- Encourage responsible adoption through intelligent pet recommendations.
- Improve coordination between adopters and animal welfare organizations.
- Support donation management and transparency.
- Promote responsible pet ownership through post-adoption monitoring.
- Provide organizations with centralized tools for managing animal welfare activities.

---

## 👩‍💻 Development Team

**Team Honeygold**

Developed as an academic project for the Bachelor of Science in Information Technology program, Academic Year 2026–2027.

---

## 💚 Our Mission

We believe that every animal deserves a safe home, responsible care, and a chance to be loved.

Through PAWSsion, we aim to make the journey from adoption to lifelong companionship more organized, accessible, and meaningful.

**More than finding homes. Building lasting connections.** 🐾

---

*PAWSsion – Pet Adoption and Welfare System | PawPon*
