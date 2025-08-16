const express = require("express");
const cors = require("cors");
require("dotenv").config();
const app = express();
const port = process.env.PORT || 5000;
const {MongoClient, ServerApiVersion, ObjectId} = require("mongodb");

//middleware
app.use(cors());
app.use(express.json());

//payment stripe key
const stripe = require("stripe")(`${process.env.PAYMENT_GATEWAY_KEY}`);

//firebase admin sdk
const admin = require("firebase-admin");
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.3sx3amx.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;
// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

const serviceAccountJson = Buffer.from(
  process.env.FB_SERVICE_KEY,
  "base64"
).toString("utf8");
const serviceAccount = JSON.parse(serviceAccountJson);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});
async function run() {
  try {
    const db = client.db("collabCorner");
    const usersCollection = db.collection("users");
    const postsCollection = db.collection("posts");
    const tagsCollection = db.collection("tags");
    const commentsCollection = db.collection("comments");
    const announcementsCollection = db.collection("announcements");
    const reportsCollection = db.collection("reports");
    const projectsCollection = db.collection("projects");
    const newsletterCollection = db.collection("newsletters");

    //custom middlewares
    const verifyFBToken = async (req, res, next) => {
      const authHeader = req.headers.authorization;

      if (!authHeader) {
        return res.status(401).send({message: "unauthorized access"});
      }
      const token = authHeader.split(" ")[1];
      if (!token) {
        return res.status(401).send({message: "unauthorized access"});
      }

      //verify token
      try {
        const decoded = await admin.auth().verifyIdToken(token);
        req.decoded = decoded;
        next();
      } catch (error) {
        res.status(403).send({message: "Forbidden Access"});
      }
    };

    const verifyAdmin = async (req, res, next) => {
      const email = req?.decoded?.email;
      const query = {email};
      const user = await usersCollection.findOne(query);
      if (!user || user.role !== "admin") {
        return res.status(403).send({message: "forbidden access"});
      }
      next();
    };
    //payment apis

    // Create a PaymentIntent
    app.post("/create-payment-intent", async (req, res) => {
      const amount = req.body.amount;
      const userEmail = req.body.userEmail;

      try {
        // Create the PaymentIntent
        const paymentIntent = await stripe.paymentIntents.create({
          amount: amount,
          currency: "usd",
          payment_method_types: ["card"],
        });

        // Send the client secret to the client
        res.json({
          clientSecret: paymentIntent.client_secret,
        });
      } catch (error) {
        res.status(500).json({error: error.message});
      }
    });
    //User APIS
    app.get("/users", verifyFBToken, async (req, res) => {
      const authEmail = req.query.email;
      const search = req.query.search;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      if (!authEmail || authEmail.trim() === "") {
        return res.status(200).send([]);
      }

      if (req.decoded.email !== authEmail) {
        return res.status(403).send({message: "Forbidden access"});
      }

      try {
        const searchQuery = search
          ? {
              $or: [
                {name: {$regex: search, $options: "i"}},
                {email: {$regex: search, $options: "i"}},
              ],
            }
          : {};

        const users = await usersCollection
          .find(searchQuery)
          .skip(skip)
          .limit(limit)
          .toArray();

        const total = await usersCollection.countDocuments(searchQuery);

        res.send({users, total});
      } catch (error) {
        res.status(500).send({
          message: "Error fetching users",
          error: error.message,
        });
      }
    });
    app.get("/users/:email", verifyFBToken, async (req, res) => {
      const email = req.params.email;
      if (req.decoded.email !== email) {
        return res.status(403).send({message: "forbidden access"});
      }
      const result = await usersCollection.findOne({email: email});
      res.send(result);
    });
    app.post("/users", async (req, res) => {
      const userInfo = req.body;
      const query = {email: userInfo.email};
      try {
        const userExist = await usersCollection.findOne(query);
        if (userExist) {
          return res.status(401).send({message: "User already exist"});
        }
        const result = await usersCollection.insertOne(userInfo);
        res.status(201).send({message: "User added Successfully", result});
      } catch (error) {
        res.status(500).send({message: "Error saving user", error});
      }
    });
    //Update Last Login User
    app.patch("/users/lastLogin", async (req, res) => {
      const {email} = req.body;

      try {
        const filter = {email};
        const updateDoc = {
          $set: {
            last_login: new Date().toISOString(),
          },
        };
        const result = await usersCollection.updateOne(filter, updateDoc);

        res
          .status(200)
          .send({message: "Last login updated successfully", result});
      } catch (error) {
        res.status(500).send({message: "Error updating last login", error});
      }
    });
    //update badges
    app.patch("/users/badges", verifyFBToken, async (req, res) => {
      const {email} = req.body;

      // Verify user token email matches request email
      if (req.decoded.email !== email) {
        return res.status(403).send({message: "Forbidden access"});
      }

      try {
        const filter = {email};
        const updateDoc = {
          $set: {
            badges: "gold",
          },
        };

        const result = await usersCollection.updateOne(filter, updateDoc);

        if (result.modifiedCount === 0) {
          return res
            .status(404)
            .send({message: "User not found or badge already gold"});
        }

        res.status(200).send({message: "User badge updated to gold"});
      } catch (error) {
        res.status(500).send({message: "Failed to update badge"});
      }
    });
    // GET /users/role/:email
    app.get("/users/role/:email", verifyFBToken, async (req, res) => {
      const email = req.params.email;

      if (req.decoded.email !== email) {
        return res.status(403).send({message: "Forbidden access"});
      }

      try {
        const user = await usersCollection.findOne({email});

        if (!user) {
          return res.status(404).send({role: null, message: "User not found"});
        }

        res.send({role: user.role});
      } catch (error) {
        res.status(500).send({role: null, message: "Internal server error"});
      }
    });

    //update role
    app.patch(
      "/users/make-admin/:id",
      verifyFBToken,
      verifyAdmin,
      async (req, res) => {
        const id = req.params.id;
        const result = await usersCollection.updateOne(
          {_id: new ObjectId(id)},
          {$set: {role: "admin"}}
        );
        res.send(result);
      }
    );
    //Posts APIs

    app.get("/posts/count", async (req, res) => {
      try {
        const email = req.query.email;

        const user = await usersCollection.findOne({email});

        // Check for gold badge
        if (user?.badges === "gold") {
          return res.send({count: 0, limitReached: false});
        }

        const count = await postsCollection.countDocuments({
          authorEmail: email,
        });

        const limitReached = count >= 5;

        res.send({count, limitReached});
      } catch (error) {
        res.status(500).send({message: "Internal Server Error"});
      }
    });

    app.post("/posts", verifyFBToken, async (req, res) => {
      const post = req.body;
      if (req.decoded.email !== post.authorEmail) {
        return res.status(403).send({message: "forbidden access "});
      }
      try {
        const result = await postsCollection.insertOne(post);
        const tag = post.tag;
        const tagFilter = {value: tag};
        if (tag) {
          await tagsCollection.updateOne(
            tagFilter,
            {
              $inc: {
                count: 1,
              },
            },
            {upsert: true}
          );
        }

        res.status(201).send(result);
      } catch (error) {
        res.status(500).send({error: "Failed to add post."});
      }
    });

    app.get("/posts", async (req, res) => {
      const {sort, search, tag, page = 1, limit = 5} = req.query;

      let query = {};

      if (search) {
        query.tags = {$in: [search.toLowerCase()]};
      }
      if (tag) {
        query.tags = {$in: [tag.toLowerCase()]};
      }

      const skip = (parseInt(page) - 1) * parseInt(limit);

      try {
        let posts = [];
        let totalCount = 0;

        if (sort === "popularity") {
          const pipeline = [
            {$match: query},
            {
              $addFields: {
                voteDifference: {$subtract: ["$upVote", "$downVote"]},
              },
            },
            {$sort: {voteDifference: -1}},
            {$skip: skip},
            {$limit: parseInt(limit)},
          ];

          posts = await postsCollection.aggregate(pipeline).toArray();
          totalCount = await postsCollection.countDocuments(query);
        } else {
          posts = await postsCollection
            .find(query)
            .sort({createdAt: -1})
            .skip(skip)
            .limit(parseInt(limit))
            .toArray();

          totalCount = await postsCollection.countDocuments(query);
        }

        res.send({posts, totalCount});
      } catch (error) {
        res.status(500).send({message: "Failed to fetch posts", error});
      }
    });

    app.get("/posts/:id", async (req, res) => {
      const id = req.params.id;
      const query = {_id: new ObjectId(id)};
      const result = await postsCollection.findOne(query);
      res.send(result);
    });
    app.get("/myPosts", verifyFBToken, async (req, res) => {
      const email = req.query.email;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;

      if (email !== req.decoded.email) {
        return res.status(403).send({message: "forbidden access"});
      }

      const query = {authorEmail: email};
      const total = await postsCollection.countDocuments(query);

      const posts = await postsCollection
        .find(query)
        .sort({createdAt: -1})
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray();

      res.send({total, posts});
    });

    app.get("/myPosts/limit", verifyFBToken, async (req, res) => {
      const email = req.query.email;
      if (req.decoded.email !== email) {
        return res.status(403).send({message: "forbidden access"});
      }
      const query = {authorEmail: email};
      const result = await postsCollection
        .find(query)
        .sort({createdAt: -1})
        .limit(3)
        .toArray();
      res.send(result);
    });
    app.delete("/posts/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;
      const filter = {_id: new ObjectId(id)};
      const result = await postsCollection.deleteOne(filter);
      res.send(result);
    });

    //vote related apis
    app.patch("/vote/:id", verifyFBToken, async (req, res) => {
      const postId = req.params.id;
      const {type, email, votedBy} = req.body;

      if (req.decoded.email !== email) {
        return res.status(403).send({message: "Forbidden access"});
      }

      if (!["upvote", "downvote"].includes(type)) {
        return res.status(400).send({message: "Invalid vote type"});
      }

      try {
        const filter = {_id: new ObjectId(postId)};

        // Check if the user has already voted
        const existingPost = await postsCollection.findOne(filter);
        const hasVoted = existingPost?.votedBy?.some(
          (v) => v.email === email && v.type === type
        );

        if (hasVoted) {
          return res
            .status(400)
            .send({message: "You already voted this type."});
        }

        const updateField = type === "upvote" ? "upVote" : "downVote";

        const update = {
          $inc: {[updateField]: 1},
          $push: {
            votedBy: {
              email,
              type,
            },
          },
        };

        const result = await postsCollection.updateOne(filter, update);

        if (result.modifiedCount === 0) {
          return res.status(404).send({message: "Post not found"});
        }

        res.send({message: `${type} vote successful`});
      } catch (error) {
        res.status(500).send({message: "Failed to vote"});
      }
    });

    //comments related apis
    app.post("/comments", verifyFBToken, async (req, res) => {
      const commentsData = req.body;

      if (req.decoded.email !== commentsData.email) {
        return res.status(403).send({message: "forbidden access"});
      }
      const result = await commentsCollection.insertOne(commentsData);
      res.send(result);
    });

    app.get("/comments/:postId", async (req, res) => {
      const postId = req.params.postId;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;

      const filter = {postId};
      const total = await commentsCollection.countDocuments(filter);
      const comments = await commentsCollection
        .find(filter)
        .skip(skip)
        .limit(limit)
        .toArray();

      res.send({comments, total});
    });

    app.patch("/comments/:id/count", async (req, res) => {
      const id = req.params.id;
      const query = {_id: new ObjectId(id)};
      const result = await postsCollection.updateOne(query, {
        $inc: {
          comments: 1,
        },
      });
      res.send(result);
    });
    app.delete(
      "/comments/:id",
      verifyFBToken,
      verifyAdmin,
      async (req, res) => {
        const commentId = req.params.id;
        if (req.decoded?.email !== req.headers.email) {
          return res.status(403).send({message: "Forbidden access"});
        }
        try {
          const result = await commentsCollection.deleteOne({
            _id: new ObjectId(commentId),
          });

          if (result.deletedCount === 0) {
            return res.status(404).json({message: "Comment not found"});
          }

          res.status(200).json({message: "Comment deleted successfully"});
        } catch (err) {
          res.status(500).json({message: "Internal server error"});
        }
      }
    );
    //Tags Related APIs
    app.get("/tags", async (req, res) => {
      const result = await tagsCollection.find().sort({count: -1}).toArray();
      res.send(result);
    });
    app.post("/tags", verifyFBToken, verifyAdmin, async (req, res) => {
      const {value, label, email} = req.body;
      if (req.decoded.email !== email) {
        return res.status(403).send({message: "forbidden access"});
      }

      try {
        const existingTag = await tagsCollection.findOne({value});
        if (existingTag) {
          return res.status(409).send({message: "Tag already exists"});
        }

        const newTag = {
          value,
          label,
          count: 0,
        };

        const result = await tagsCollection.insertOne(newTag);
        res
          .status(201)
          .send({message: "Tag added successfully", tagId: result.insertedId});
      } catch (error) {
        res
          .status(500)
          .send({message: "Failed to add tag", error: error.message});
      }
    });
    app.patch("/tags/increment", async (req, res) => {
      const {tags} = req.body;

      try {
        const bulkOperations = tags.map((tag) => ({
          updateOne: {
            filter: {value: tag},
            update: {$inc: {count: 1}},
          },
        }));

        const result = await tagsCollection.bulkWrite(bulkOperations);
        res.send({message: "Tag counts updated", result});
      } catch (error) {
        res
          .status(500)
          .send({message: "Failed to increment tag counts", error});
      }
    });
    app.patch("/tags/decrement", async (req, res) => {
      const {tags} = req.body;

      try {
        const bulkOperations = tags.map((tag) => ({
          updateOne: {
            filter: {value: tag},
            update: {$inc: {count: -1}},
          },
        }));

        const result = await tagsCollection.bulkWrite(bulkOperations);
        res.send({message: "Tag counts decremented", result});
      } catch (error) {
        res
          .status(500)
          .send({message: "Failed to decrement tag counts", error});
      }
    });

    //States API

    app.get("/admin/stats", verifyFBToken, verifyAdmin, async (req, res) => {
      if (req?.decoded?.email !== req?.headers?.email) {
        return res.status(403).send({message: "forbidden access"});
      }
      try {
        const postCount = await postsCollection.estimatedDocumentCount();
        const commentCount = await commentsCollection.estimatedDocumentCount();
        const userCount = await usersCollection.estimatedDocumentCount();

        res.send({
          postCount,
          userCount,
          commentCount,
        });
      } catch (error) {
        res.status(500).send({error: "Failed to fetch admin stats"});
      }
    });

    //report apis
    app.get("/reports", verifyFBToken, verifyAdmin, async (req, res) => {
      if (req.decoded?.email !== req.headers?.email) {
        return res.status(403).send({message: "Forbidden access"});
      }

      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const total = await db.collection("reports").countDocuments();
        const reports = await db
          .collection("reports")
          .find()
          .sort({reportedAt: -1})
          .skip(skip)
          .limit(limit)
          .toArray();

        res.send({reports, total});
      } catch (error) {
        res.status(500).send({message: "Failed to fetch reports"});
      }
    });

    const {ObjectId} = require("mongodb");

    app.post("/reports", async (req, res) => {
      const {commentId, feedback, reportedByEmail} = req.body;

      if (!commentId || !feedback || !reportedByEmail) {
        return res.status(400).json({
          message: "commentId, feedback, and reportedByEmail are required.",
        });
      }

      try {
        // Get the comment
        const comment = await commentsCollection.findOne({
          _id: new ObjectId(commentId),
        });

        if (!comment) {
          return res.status(404).json({message: "Comment not found."});
        }

        // Check if already reported by the same user
        const existingReport = await reportsCollection.findOne({
          commentId: new ObjectId(commentId),
          reportedByEmail: reportedByEmail.toLowerCase(),
        });

        if (existingReport) {
          return res
            .status(409)
            .json({message: "You have already reported this comment."});
        }

        // Create new report
        const newReport = {
          commentId: new ObjectId(commentId),
          feedback,
          reportedByEmail: reportedByEmail.toLowerCase(),
          commenterEmail: comment.email || "unknown",
          commentText: comment.comments || "",
          commenterName: comment.name || "",
          reportedAt: new Date(),
          status: "pending",
        };

        const result = await reportsCollection.insertOne(newReport);

        res.status(201).json({
          message: "Report submitted successfully",
          reportId: result.insertedId,
        });
      } catch (error) {
        res.status(500).json({message: "Internal server error"});
      }
    });
    app.patch(
      "/reports/:id/action",
      verifyFBToken,
      verifyAdmin,
      async (req, res) => {
        const {id} = req.params;
        const {action} = req.body;

        if (req.headers.email !== req.decoded.email) {
          return res.status(403).send({message: "forbidden access"});
        }
        try {
          const result = await reportsCollection.updateOne(
            {_id: new ObjectId(id)},
            {
              $set: {
                status: action,
              },
            }
          );

          if (result.modifiedCount === 0) {
            return res
              .status(404)
              .json({message: "Report not found or already updated."});
          }

          res.json({message: `Report marked as ${action}.`});
        } catch (error) {
          res.status(500).json({message: "Failed to update report."});
        }
      }
    );
    //announcement
    app.post("/announcements", verifyFBToken, verifyAdmin, async (req, res) => {
      const data = req.body;
      if (req.decoded?.email !== data?.authorEmail) {
        return res.status(403).send({message: "Forbidden access"});
      }
      const result = await announcementsCollection.insertOne(data);
      res.send(result);
    });
    app.get("/announcements", async (req, res) => {
      const result = await announcementsCollection.find().toArray();
      res.send(result);
    });
    app.get("/announcements/count", async (req, res) => {
      const result = await announcementsCollection.estimatedDocumentCount();
      res.send({count: result});
    });

    app.post("/projects", async (req, res) => {
      const data = req.body;
      const result = await projectsCollection.insertOne(data);
      res.send(result);
    });

    // POST /newsletter
    app.post("/newsletter", async (req, res) => {
      try {
        const {email} = req.body;

        if (!email) {
          return res.status(400).send({message: "Email is required"});
        }

        const result = await newsletterCollection.insertOne({
          email,
          subscribedAt: new Date(),
        });

        if (result.insertedId) {
          res.send({
            insertedId: result.insertedId,
            message: "Subscribed successfully",
          });
        } else {
          res.status(500).send({message: "Failed to subscribe"});
        }
      } catch (error) {
        console.error(error);
        res.status(500).send({message: "Server error", error});
      }
    });

    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();
    // // // Send a ping to confirm a successful connection
    // await client.db("admin").command({ping: 1});
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);
app.get("/", (req, res) => res.send("Hello World!"));
app.listen(port, () => {
  console.log("Server Started");
});
