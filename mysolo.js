const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const bodyParser = require("body-parser");
const bcrypt = require("bcrypt");

const app = express();
app.use(bodyParser.urlencoded({ extended: true }));

app.use(session({
  secret: "review-secret",
  resave: false,
  saveUninitialized: true
}));

mongoose.connect("mongodb://127.0.0.1:27017/productReviewDB", {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log("✅ MongoDB Connected"));

const userSchema = new mongoose.Schema({
  username: String,
  password: String
});
const User = mongoose.model("User", userSchema);

const reviewSchema = new mongoose.Schema({
  user: String,
  content: String
});

const productSchema = new mongoose.Schema({
  name: String,
  description: String,
  image: String,
  uploader: String,
  reviews: [reviewSchema]
});
const Product = mongoose.model("Product", productSchema);


function isLoggedIn(req, res, next) {
  if (req.session.user) next();
  else res.redirect("/login");
}


app.get("/", async (req, res) => {
  const products = await Product.find();
  const user = req.session.user;

  const productList = products.map(p => `
    <div style="border:1px solid #ccc; margin:10px; padding:10px;">
      <h2>${p.name}</h2>
      <img src="${p.image}" style="max-width:200px;" />
      <p>${p.description}</p>
      <p><strong>Uploaded by:</strong> ${p.uploader}</p>

      <form method="POST" action="/review/${p._id}">
        <input name="content" placeholder="Write a review..." required />
        <button>Submit Review</button>
      </form>

      <div style="margin-left:20px;">
        ${p.reviews.map(r => `<p><strong>${r.user}:</strong> ${r.content}</p>`).join("")}
      </div>

      ${user === p.uploader ? `
        <form method="GET" action="/edit/${p._id}"><button>Edit</button></form>
        <form method="POST" action="/delete/${p._id}"><button>Delete</button></form>
      ` : ""}
    </div>
  `).join("");

  res.send(`
    <html>
    <body style="font-family:sans-serif; padding:20px;">
      <h1>🛍️ Product Review Platform</h1>
      <h3>Welcome ${user || "Guest"}</h3>

      ${user ? `
        <form method="POST" action="/add">
          <input name="name" placeholder="Product Name" required />
          <input name="image" placeholder="Image URL" required />
          <textarea name="description" placeholder="Description" required></textarea>
          <button>Add Product</button>
        </form>
        <form method="POST" action="/logout"><button>Logout</button></form>
      ` : `
        <a href="/login">Login</a> | <a href="/signup">Sign Up</a>
      `}

      <hr/>
      ${productList}
    </body>
    </html>
  `);
});


app.get("/signup", (req, res) => {
  res.send(`<form method="POST" action="/signup">
    <input name="username" placeholder="Username" required />
    <input type="password" name="password" placeholder="Password" required />
    <button>Sign Up</button>
  </form>`);
});
app.post("/signup", async (req, res) => {
  const { username, password } = req.body;
  const hash = await bcrypt.hash(password, 10);
  await User.create({ username, password: hash });
  res.redirect("/login");
});


app.get("/login", (req, res) => {
  res.send(`<form method="POST" action="/login">
    <input name="username" placeholder="Username" required />
    <input type="password" name="password" placeholder="Password" required />
    <button>Login</button>
  </form>`);
});
app.post("/login", async (req, res) => {
  const user = await User.findOne({ username: req.body.username });
  if (user && await bcrypt.compare(req.body.password, user.password)) {
    req.session.user = user.username;
    res.redirect("/");
  } else {
    res.send("Login failed. <a href='/login'>Try again</a>");
  }
});


app.post("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});


app.post("/add", isLoggedIn, async (req, res) => {
  await Product.create({
    name: req.body.name,
    description: req.body.description,
    image: req.body.image,
    uploader: req.session.user,
    reviews: []
  });
  res.redirect("/");
});


app.post("/review/:id", isLoggedIn, async (req, res) => {
  await Product.findByIdAndUpdate(req.params.id, {
    $push: { reviews: { user: req.session.user, content: req.body.content } }
  });
  res.redirect("/");
});

app.get("/edit/:id", isLoggedIn, async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (product.uploader !== req.session.user) return res.redirect("/");

  res.send(`<form method="POST" action="/edit/${product._id}">
    <input name="name" value="${product.name}" required />
    <input name="image" value="${product.image}" required />
    <textarea name="description" required>${product.description}</textarea>
    <button>Update</button>
  </form>`);
});
app.post("/edit/:id", isLoggedIn, async (req, res) => {
  await Product.findOneAndUpdate(
    { _id: req.params.id, uploader: req.session.user },
    {
      name: req.body.name,
      image: req.body.image,
      description: req.body.description
    }
  );
  res.redirect("/");
});


app.post("/delete/:id", isLoggedIn, async (req, res) => {
  await Product.deleteOne({ _id: req.params.id, uploader: req.session.user });
  res.redirect("/");
});

app.listen(3000, () => console.log("✅ Server running at http://localhost:3000"));
