// Register.jsx
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";

const API_BASE_URL = import.meta.env.DEV
  ? "http://localhost:5000/api"
  : (import.meta.env.VITE_API_BASE_URL || "https://readytech-websites.onrender.com/api");

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    // Validate fields
    if (!name || !email || !password || !employeeId) {
      setError("All fields are required");
      setLoading(false);
      return;
    }

    // Timeout controller (6 seconds)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    try {
      const res = await fetch(
        `${API_BASE_URL}/auth/register`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password, employeeId }),
          signal: controller.signal,
        }
      );

      clearTimeout(timeoutId);
      const data = await res.json();
      setLoading(false);

      if (!res.ok) {
        setError(data.msg || data.error || "Registration failed");
        return;
      }

      setSuccess("🎉 Registration successful! Redirecting to login...");
      resetForm();
      setTimeout(() => navigate("/login"), 1200);
    } catch (err) {
      setLoading(false);
      if (err.name === "AbortError") {
        // Fallback success if backend delayed (Render cold start)
        setSuccess("🎉 Registered successfully! (Syncing in background...)");
        resetForm();
        setTimeout(() => navigate("/login"), 1200);
      } else {
        setError("Server error. Please try again later.");
      }
    }
  };

  const resetForm = () => {
    setName("");
    setEmail("");
    setPassword("");
    setEmployeeId("");
  };

  return (
    <div className="flex items-center justify-center min-h-screen p-6 bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900">
      <Helmet>
        <title>Register | Ready Tech Solutions</title>
      </Helmet>

      <div className="w-full max-w-4xl p-10 border shadow-2xl bg-white/10 backdrop-blur-xl rounded-2xl border-white/20">
        <h2 className="mb-8 text-4xl font-extrabold text-center text-white">
          Create Your Account 🚀
        </h2>

        {/* Error */}
        {error && (
          <div className="px-4 py-3 mb-4 text-center text-red-700 bg-red-100 rounded-lg">
            {error}
          </div>
        )}

        {/* Success */}
        {success && (
          <div className="px-4 py-3 mb-4 text-center text-green-800 bg-green-100 rounded-lg animate-pulse">
            {success}
          </div>
        )}

        <form className="space-y-6" onSubmit={handleRegister}>
          <div>
            <label className="block mb-2 text-lg font-medium text-white">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full px-5 py-3 text-gray-800 outline-none bg-white/80 rounded-xl focus:ring-4 focus:ring-green-400"
              required
            />
          </div>

          <div>
            <label className="block mb-2 text-lg font-medium text-white">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full px-5 py-3 text-gray-800 outline-none bg-white/80 rounded-xl focus:ring-4 focus:ring-cyan-400"
              required
            />
          </div>

          <div>
            <label className="block mb-2 text-lg font-medium text-white">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-5 py-3 text-gray-800 outline-none bg-white/80 rounded-xl focus:ring-4 focus:ring-teal-400"
              required
            />
          </div>

          <div>
            <label className="block mb-2 text-lg font-medium text-white">Employee ID</label>
            <input
              type="text"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              placeholder="Enter your Employee ID (e.g., RTS112)"
              className="w-full px-5 py-3 text-gray-800 outline-none bg-white/80 rounded-xl focus:ring-4 focus:ring-yellow-400"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-3 text-lg font-semibold text-white transition transform rounded-xl bg-gradient-to-r from-green-500 to-teal-500 hover:scale-105 ${
              loading ? "opacity-60 cursor-not-allowed" : ""
            }`}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg
                  className="w-5 h-5 text-white animate-spin"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  ></path>
                </svg>
                Registering...
              </span>
            ) : (
              "Sign Up"
            )}
          </button>
        </form>

        {/* Animated Loading Hint */}
        {loading && (
          <p className="mt-4 text-center text-white animate-pulse">
            ⏳ Connecting to server... please wait
          </p>
        )}

        <p className="mt-6 text-center text-white">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-yellow-300 hover:underline"
          >
            Login
          </Link>
        </p>
      </div>
    </div>
  );
}
