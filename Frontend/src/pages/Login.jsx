import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { FaUserShield, FaUserTie } from "react-icons/fa";

// 🖼 Role-based Backgrounds
import AdminBg from "../assets/images/landing.jpg"; // premium office / control room
import EmployeeBg from "../assets/images/p3.jpg"; // teamwork / workspace

export default function Login() {
  const navigate = useNavigate();
  const [role, setRole] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Fetch selected role
  useEffect(() => {
    const selectedRole = localStorage.getItem("selectedRole");
    if (!selectedRole) {
      navigate("/dashboard");
    } else {
      setRole(selectedRole);
    }
  }, [navigate]);

  // Local development uses the local backend.
  // Production uses the configured production API URL.
  const API_BASE = (
    import.meta.env.DEV
      ? "http://localhost:5000/api"
      : (
          import.meta.env.VITE_API_BASE_URL ||
          import.meta.env.VITE_API_URL ||
          "https://readytech-websites.onrender.com/api"
        )
  ).replace(/\/+$/, "");

  const handleLogin = async (e) => {
    e.preventDefault();

    if (loading) return;

    setError("");

    if (!role || !email.trim() || !password || !employeeId.trim()) {
      setError("All fields are required.");
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          employeeId: employeeId.trim(),
        }),
        credentials: "include",
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.msg || data.message || "Login failed. Please check your credentials."
        );
      }

      const userRole = data.user?.role?.toLowerCase();

      if (!data.token || !data.user ||
          (userRole !== "admin" && userRole !== "employee")) {
        throw new Error("Invalid login response from server.");
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      navigate(
        userRole === "admin" ? "/admin-dashboard" : "/employee-dashboard",
        { replace: true }
      );
    } catch (err) {
      console.error("Login error:", err);

      if (err.name === "AbortError") {
        setError("Login request timed out. Please check whether the local backend and database are running.");
      } else {
        setError(
          err.message || "Unable to connect to the login server."
        );
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  if (!role) return null;

  // 🎨 Dynamic Theme by Role
  const isAdmin = role === "admin";
  const bgImage = isAdmin ? AdminBg : EmployeeBg;
  const accentClasses = isAdmin
    ? "bg-yellow-400 text-black hover:bg-yellow-500"
    : "bg-blue-400 text-black hover:bg-blue-500";

  return (
    <div
      className="flex items-center justify-center min-h-screen bg-center bg-no-repeat bg-cover"
      style={{
        backgroundImage: `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.7)), url(${bgImage})`,
      }}
    >
      <Helmet>
        <title>{isAdmin ? "Admin Login" : "Employee Login"} | ReadyTech</title>
      </Helmet>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-sm p-8 text-white border shadow-2xl bg-black/60 backdrop-blur-md rounded-2xl border-white/10"
      >
        {/* Role Icon + Title */}
        <div className="flex flex-col items-center mb-6">
          <div
            className={`w-16 h-16 flex items-center justify-center rounded-full mb-4 text-3xl ${
              isAdmin
                ? "bg-yellow-400/20 text-yellow-400"
                : "bg-blue-400/20 text-blue-400"
            }`}
          >
            {isAdmin ? <FaUserShield /> : <FaUserTie />}
          </div>

          <motion.h1
            initial={{ y: -10 }}
            animate={{ y: 0 }}
            className="text-2xl font-bold tracking-wide"
          >
            {isAdmin ? "Admin Login" : "Employee Login"}
          </motion.h1>

          <span
            className={`mt-2 px-3 py-1 text-xs font-semibold rounded-full ${
              isAdmin
                ? "bg-yellow-500/20 text-yellow-300 border border-yellow-400/40"
                : "bg-blue-500/20 text-blue-300 border border-blue-400/40"
            }`}
          >
            {isAdmin ? "Admin Access Only" : "Employee Access Only"}
          </span>
        </div>

        {/* Error Message */}
        {error && (
          <p className="p-2 mb-3 text-sm font-medium text-red-400 rounded-lg bg-red-500/10">
            ⚠️ {error}
          </p>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="flex flex-col space-y-4">
          <input
            type="email"
            placeholder="Official Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-4 py-2 text-white placeholder-gray-300 border rounded-lg bg-white/10 border-white/20 focus:outline-none focus:ring-2 focus:ring-green-400"
            required
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="px-4 py-2 text-white placeholder-gray-300 border rounded-lg bg-white/10 border-white/20 focus:outline-none focus:ring-2 focus:ring-green-400"
            required
          />

          <input
            type="text"
            placeholder="Employee ID (e.g., RTS1001)"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="px-4 py-2 text-white placeholder-gray-300 border rounded-lg bg-white/10 border-white/20 focus:outline-none focus:ring-2 focus:ring-green-400"
            required
          />

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className={`w-full py-2 font-semibold rounded-lg shadow-md transition-all ${
              loading ? "opacity-70 cursor-not-allowed" : "hover:scale-105"
            } ${accentClasses}`}
          >
            {loading
              ? "Signing in..."
              : isAdmin
                ? "Login as Admin"
                : "Login as Employee"}
          </button>
        </form>

        {/* Footer */}
        <div className="mt-6 text-center">
          <p className="text-xs text-gray-300">
            🚀 ReadyTech Secure Portal • {new Date().getFullYear()}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
