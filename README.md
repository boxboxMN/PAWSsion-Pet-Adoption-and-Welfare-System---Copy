# PAWSsion | PawPon 🐾
### A Web-Based Pet Adoption and Welfare Platform with AI-Assisted Matchmaking and Analytics

**Developed by Team Honeygold | Academic Year 2026–2027**

PAWSsion (PawPon) is a web-based pet adoption and welfare management platform designed to strengthen the connection between prospective adopters and animal welfare organizations. It provides a centralized environment for managing pet adoption, coordinating donations, monitoring animal welfare, and facilitating communication between adopters and partner organizations.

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

- Intelligent pet recommendations based on adopter preferences.
- Semantic similarity analysis of pet descriptions and behavioral characteristics.
- Matching based on behavioral compatibility, age, and sex preferences.
- Personalized recommendations to support more informed adoption decisions.

### 2. Pet Adoption Management
Provides an organized adoption process for both adopters and partner organizations.

**For Adopters:**
- Browse available pets and view detailed pet profiles.
- Submit adoption applications.
- Track application status and review application details.
- Receive interview schedules and application notifications.
- Request interview rescheduling when necessary.
- Reapply when an application is declined, where permitted.

**For Organizations:**
- Add, edit, archive, and manage pet profiles.
- Monitor available, pending, and adopted pets.
- Review and evaluate adoption applications.
- Approve or decline applications.
- Schedule and manage adoption interviews.
- Review applicant information and coordinate adoption decisions.

### 3. Donation Management
Facilitates donation coordination between adopters, donors, and partner organizations.

- Cash donation submissions and management.
- In-kind donation submissions for items and supplies.
- Upload donation receipts and supporting proof.
- Organization-side donation verification.
- Donation status tracking and rejection reasons.
- Donation records for monitoring and management.

### 4. Post-Adoption Welfare Monitoring (Kamustahan)
Supports continued communication between adopters and organizations after an animal has been adopted.

- Submit post-adoption updates and pet photos.
- Record health and behavioral observations.
- Monitor pet wellness information through structured checklists.
- Provide updates regarding appetite, activity, behavior, and general health.
- Allow organizations to review submitted updates and provide responses.
- Support follow-up recommendations and welfare consultations.

### 5. Analytics and Dashboard
Provides role-specific dashboards and management insights.

- Overview of platform activities and records.
- Adoption and application monitoring.
- Donation management summaries.
- Organization and user activity monitoring.
- Dashboard information relevant to each user role.

### 6. Notification and Communication
Keeps users informed about relevant activities and changes throughout the platform.

- Adoption application status updates.
- Interview scheduling and rescheduling notifications.
- Donation status notifications.
- Pet welfare update notifications.
- Account-related notifications.
- Feedback and support updates.

### 7. Account and Organization Management
Provides administrative tools for managing platform users and partner organizations.

- Account registration and authentication.
- User and organization profile management.
- Organization registration and approval workflows.
- Account status management.
- Administrative activity logs.
- Feedback and support management.
- Dynamic user guides and platform settings.

### 8. Security and Validation
Incorporates security-related measures and input validation throughout the application.

- Login attempt monitoring and temporary account lockout.
- Input validation and data sanitization.
- Protected account and profile operations.
- Session-based authentication and access control.
- Administrative activity logging.
- Security header configuration and related security improvements.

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

1. **Frontend Layer** – Provides the interfaces for adopters, partner organizations, and administrators.
2. **Backend Layer** – Handles application requests, authentication, business logic, and communication with the database.
3. **Database Layer** – Stores account information, pet records, adoption applications, donations, notifications, and welfare updates.
4. **Matchmaking Service** – Processes pet recommendation requests through a separate Python-based API.

The matchmaking component communicates with the main application backend to process recommendation requests and return matching results.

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
git clone https://github.com/your-username/PAWSsion-Pet-Adoption-and-Welfare-System.git
```

Navigate into the project directory:

```bash
cd PAWSsion-Pet-Adoption-and-Welfare-System
```

### 2. Set Up the Database

1. Open the XAMPP Control Panel.
2. Start Apache and MySQL.
3. Open phpMyAdmin.
4. Create a database named `pawpon_db`.
5. Import the database SQL file provided by the project team.
6. Configure the application's database connection settings.

**Note:** Use the database export corresponding to the current version of the application. Older database exports may not contain the required tables and columns.

### 3. Install Node.js Dependencies

From the project root directory, run:

```bash
npm install
```

Make sure the required environment variables and application configurations are properly set before starting the backend.

### 4. Set Up the Python Matchmaking API

Navigate to the Python API directory:

```bash
cd flask-api
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate the virtual environment on Windows:

```bash
.venv\Scripts\activate
```

Install the required Python packages:

```bash
pip install -r requirements.txt
```

### 5. Start the Matchmaking API

While inside the `flask-api` directory, run:

```bash
python app.py
```

Keep this terminal running while using the matchmaking functionality.

### 6. Start the Main Application Backend

Open another terminal, navigate to the project root directory, and execute:

```bash
node server.js
```

### 7. Access the Application

Open the local application URL configured by the project in your browser.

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
