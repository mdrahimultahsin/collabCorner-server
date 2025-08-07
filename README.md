# 🧠 CollabCorner Backend

CollabCorner is a full-featured **MERN stack forum application**. This repository contains the **backend** code built using:

- 🟢 **Node.js**
- ⚡ **Express.js**
- 🍃 **MongoDB**
- 🔐 **Firebase Admin SDK**

🌐 **Live API Base URL**: [https://collab-corner-server.vercel.app](https://collab-corner-server.vercel.app)

It supports user authentication, post creation, commenting, upvoting/downvoting, membership features, reporting system, and full admin capabilities.

---
 


## 🔗 API Endpoints (Simplified)

### 🔐 Auth & Users

- `POST /users` – Register a new user  
- `GET /users` – Get all users (with search & pagination)  
- `PATCH /users/make-admin/:id` – Make a user an admin  
- `GET /users/role/:email` – Get user role by email  
- `PATCH /users/badges` – Upgrade user to gold badge  
- `PATCH /users/lastLogin` – Update last login timestamp  

---

### 📝 Posts

- `GET /posts` – Get all posts (supports sorting, search, tags, pagination)  
- `GET /posts/:id` – Get single post by ID  
- `POST /posts` – Create a new post  
- `DELETE /posts/:id` – Delete a post  
- `PATCH /vote/:id` – Upvote or downvote a post  
- `GET /posts/count` – Count of posts by a user  
- `GET /myPosts` – Get logged-in user’s posts  
- `GET /myPosts/limit` – Get latest 3 posts of user  

---

### 💬 Comments

- `POST /comments` – Add a comment to a post  
- `GET /comments/:postId` – Get all comments for a specific post  
- `PATCH /comments/:id/count` – Increase comment count on a post  
- `DELETE /comments/:id` – Delete a comment (admin only)  

---

### 🚩 Reports (Admin)

- `POST /reports` – Report a comment  
- `GET /reports` – View all reported comments (admin only)  
- `PATCH /reports/:id/action` – Change report status (reviewed/pending/dismissed/deleted)  

---

### 📢 Announcements

- `POST /announcements` – Create a new announcement  
- `GET /announcements` – Get all announcements  
- `GET /announcements/count` – Get total number of announcements  

---

### 🏷️ Tags

- `GET /tags` – Get all available tags  
- `POST /tags` – Add a new tag (admin only)  
- `PATCH /tags/increment` – Increment tag usage count  

---

### 💳 Payment

- `POST /create-payment-intent` – Create Stripe payment intent for membership  

---

### 📊 Admin Stats

- `GET /admin/stats` – Get total number of posts, users, and comments (admin dashboard)
