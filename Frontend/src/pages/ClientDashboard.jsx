import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import {
  Search,
  MapPin,
  Star,
  ShieldCheck,
  Wrench,
  User,
  LogOut,
  Briefcase,
  X,
  CalendarDays,
  ClipboardList,
  RefreshCw,
  ArrowRight,
  House,
  Pencil,
  Send,
  Save,
  Mail,
  Phone,
  MapPinned,
  ChevronDown,
  Menu,
} from "lucide-react";

import "./ClientDashboard.css";
import logo from "../assets/proquire-logo.png";

// IMPORTANT: Use a normal URL here.
const API = "https://proquire.onrender.com/api";
const SERVER_URL = "https://proquire.onrender.com";

function getImageUrl(imagePath, folder = "") {
  if (!imagePath) return "";

  if (/^https?:\/\//i.test(imagePath)) {
    return imagePath;
  }

  const cleanPath = imagePath.replace(/\\/g, "/").replace(/^\/+/, "");

  if (cleanPath.startsWith("uploads/")) {
    return `${SERVER_URL}/${cleanPath}`;
  }

  if (folder) {
    return `${SERVER_URL}/uploads/${folder}/${cleanPath}`;
  }

  return `${SERVER_URL}/uploads/${cleanPath}`;
}

function getToken() {
  return sessionStorage.getItem("token");
}

function generateTimeSlots(availability) {
  const slots = [];

  const toMinutes = (time) => {
    if (!time) return null;

    const [hours, minutes] = time.split(":").map(Number);

    return hours * 60 + minutes;
  };

  availability.forEach((item) => {
    const start = toMinutes(item.available_from);
    const end = toMinutes(item.available_to);

    if (start === null || end === null || end <= start) {
      return;
    }

    // Only offer appointment start times that allow
    // a full 30-minute appointment within the window.
    for (let minutes = start; minutes + 30 <= end; minutes += 30) {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;

      const value =
        `${String(hours).padStart(2, "0")}:` +
        `${String(mins).padStart(2, "0")}`;

      if (!slots.includes(value)) {
        slots.push(value);
      }
    }
  });

  return slots.sort();
}

function formatTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.split(":").map(Number);

  const date = new Date();
  date.setHours(hours, minutes, 0, 0);

  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

const getLocalDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getCalendarDays = (month) => {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();

  const firstDay = new Date(year, monthIndex, 1);
  const startDate = new Date(year, monthIndex, 1 - firstDay.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    return date;
  });
};

const isTechnicianWorkingOnDate = (date, schedule) => {
  const selectedDay = date
    .toLocaleDateString("en-US", { weekday: "long" })
    .slice(0, 3)
    .toLowerCase();

  return schedule.some(
    (item) =>
      String(item.available_day).slice(0, 3).toLowerCase() === selectedDay,
  );
};

function ClientDashboard() {
  const navigate = useNavigate();
  const token = getToken();

  const authConfig = {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };

  // --------------------------------------------------
  // DASHBOARD STATE
  // --------------------------------------------------

  const [user, setUser] = useState(null);

  const [technicians, setTechnicians] = useState([]);
  const [agencies, setAgencies] = useState([]);
  const [categories, setCategories] = useState([]);
  const [requests, setRequests] = useState([]);

  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");

  const [activeTab, setActiveTab] = useState("find");

  const [selectedTechnician, setSelectedTechnician] = useState(null);
  const [selectedAgency, setSelectedAgency] = useState(null);
  const [profileToView, setProfileToView] = useState(null);

  const [agencyAvailability, setAgencyAvailability] = useState(null);
  const [agencyAvailabilityLoading, setAgencyAvailabilityLoading] =
    useState(false);
  const [agencyAvailabilityError, setAgencyAvailabilityError] = useState("");
  const [selectedServiceCategory, setSelectedServiceCategory] = useState("");

  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [serviceDate, setServiceDate] = useState("");
  const [serviceTime, setServiceTime] = useState("");

  const [technicianAvailability, setTechnicianAvailability] = useState([]);

  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  const [availabilityError, setAvailabilityError] = useState("");

  const [loading, setLoading] = useState(true);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [success, setSuccess] = useState("");

  const [menuOpen, setMenuOpen] = useState(false);

  const [agencySpecialisations, setAgencySpecialisations] = useState([]);
  const [agencySpecialisationsLoading, setAgencySpecialisationsLoading] =
    useState(false);
  const [agencySpecialisationsError, setAgencySpecialisationsError] =
    useState("");

  const [agencyTechnicians, setAgencyTechnicians] = useState([]);
  const [agencyTechniciansLoading, setAgencyTechniciansLoading] =
    useState(false);
  const [agencyTechniciansError, setAgencyTechniciansError] = useState("");

  const [selectedAgencyTechnician, setSelectedAgencyTechnician] =
    useState(null);
  const [agencyTechnicianAvailability, setAgencyTechnicianAvailability] =
    useState([]);
  const [
    agencyTechnicianAvailabilityLoading,
    setAgencyTechnicianAvailabilityLoading,
  ] = useState(false);
  const [
    agencyTechnicianAvailabilityError,
    setAgencyTechnicianAvailabilityError,
  ] = useState("");

  const [calendarMonth, setCalendarMonth] = useState(new Date());

  // --------------------------------------------------
  // REVIEW STATE
  // --------------------------------------------------

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  const [selectedReviewRequest, setSelectedReviewRequest] = useState(null);

  const [reviewError, setReviewError] = useState("");

  // --------------------------------------------------
  // PROFILE STATE
  // --------------------------------------------------

  const [profileOpen, setProfileOpen] = useState(false);

  const [profileLoading, setProfileLoading] = useState(false);

  const [profileSaving, setProfileSaving] = useState(false);

  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  const selectedAgencyDateAvailability = serviceDate
    ? agencyTechnicianAvailability.filter((item) => {
        const selectedDate = new Date(`${serviceDate}T00:00:00`);

        const selectedDay = selectedDate
          .toLocaleDateString("en-US", { weekday: "long" })
          .slice(0, 3)
          .toLowerCase();

        return (
          String(item.available_day).slice(0, 3).toLowerCase() === selectedDay
        );
      })
    : [];

  const agencyAvailableTimeSlots = generateTimeSlots(
    selectedAgencyDateAvailability,
  );

  // Determines whether the client already has a profile.
  const [profileExists, setProfileExists] = useState(false);

  const [profile, setProfile] = useState({
    full_name: "",
    email: "",
    phone: "",
    location: "",
  });

  // --------------------------------------------------
  // INITIAL PAGE LOAD
  // --------------------------------------------------

  useEffect(() => {
    if (!token) {
      navigate("/login?role=client");
      return;
    }

    try {
      const savedUser = sessionStorage.getItem("user");

      if (savedUser) {
        const parsedUser = JSON.parse(savedUser);

        setUser(parsedUser);

        // Use existing login details while loading
        // the full client profile from the backend.
        setProfile((previous) => ({
          ...previous,
          full_name: parsedUser.full_name || parsedUser.name || "",
          email: parsedUser.email || "",
          phone: parsedUser.phone || "",
          location: parsedUser.location || "",
        }));
      }
    } catch (err) {
      console.error("Saved user loading error:", err);
    }

    fetchDashboardData();
    fetchProfile();
  }, []);

  // --------------------------------------------------
  // LOAD TECHNICIAN AVAILABILITY FOR SELECTED DATE
  // --------------------------------------------------

  useEffect(() => {
    if (!selectedTechnician || !serviceDate) {
      setTechnicianAvailability([]);
      setServiceTime("");
      setAvailabilityError("");
      return;
    }

    let cancelled = false;

    const fetchAvailability = async () => {
      setAvailabilityLoading(true);
      setAvailabilityError("");
      setTechnicianAvailability([]);
      setServiceTime("");

      try {
        // Parse the date as a calendar date, avoiding
        // timezone shifts when determining the weekday.
        const [year, month, day] = serviceDate.split("-").map(Number);

        const selectedDay = new Date(Date.UTC(year, month - 1, day));

        const weekdays = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ];

        const dayName = weekdays[selectedDay.getUTCDay()];

        const response = await api.get(
          `/availability/technician/${selectedTechnician.technician_id}`,
        );

        if (cancelled) return;

        const allAvailability = Array.isArray(response.data)
          ? response.data
          : [];

        const matchingAvailability = allAvailability.filter((item) => {
          return (
            String(item.available_day).toLowerCase() === dayName.toLowerCase()
          );
        });

        setTechnicianAvailability(matchingAvailability);

        if (matchingAvailability.length === 0) {
          setAvailabilityError(
            `This technician has no availability saved for ${dayName}. Please select another date.`,
          );
        }
      } catch (err) {
        if (cancelled) return;

        console.error("Availability loading error:", err);

        setAvailabilityError(
          err.response?.data?.message ||
            "Unable to load this technician's availability. Please try again.",
        );
      } finally {
        if (!cancelled) {
          setAvailabilityLoading(false);
        }
      }
    };

    fetchAvailability();

    return () => {
      cancelled = true;
    };
  }, [selectedTechnician, serviceDate]);

  useEffect(() => {
    if (!selectedAgency?.agency_id) return;

    const fetchAgencySpecialisations = async () => {
      setAgencySpecialisationsLoading(true);
      setAgencySpecialisationsError("");

      try {
        const response = await api.get(
          `/agencies/technicians/${selectedAgency.agency_id}/specialisations`,
        );

        setAgencySpecialisations(response.data);
      } catch (error) {
        console.error("Error loading agency specialisations:", error);
        setAgencySpecialisationsError(
          "Unable to load this agency's services. Please try again.",
        );
      } finally {
        setAgencySpecialisationsLoading(false);
      }
    };

    fetchAgencySpecialisations();
  }, [selectedAgency]);

  useEffect(() => {
    if (!selectedAgency?.agency_id || !selectedServiceCategory) {
      setAgencyTechnicians([]);
      setSelectedAgencyTechnician(null);
      return;
    }

    const fetchAgencyTechnicians = async () => {
      setAgencyTechniciansLoading(true);
      setAgencyTechniciansError("");
      setAgencyTechnicians([]);
      setSelectedAgencyTechnician(null);
      setAgencyTechnicianAvailability([]);

      try {
        const response = await api.get(
          `/agencies/technicians/${selectedAgency.agency_id}/by-category/${selectedServiceCategory}`,
        );

        setAgencyTechnicians(response.data);
      } catch (error) {
        console.error("Error loading agency technicians:", error);
        setAgencyTechniciansError(
          "Unable to load technicians for this service.",
        );
      } finally {
        setAgencyTechniciansLoading(false);
      }
    };

    fetchAgencyTechnicians();
  }, [selectedAgency, selectedServiceCategory]);

  useEffect(() => {
    if (!selectedAgencyTechnician?.technician_id) {
      setAgencyTechnicianAvailability([]);
      return;
    }

    const fetchAgencyTechnicianAvailability = async () => {
      setAgencyTechnicianAvailabilityLoading(true);
      setAgencyTechnicianAvailabilityError("");
      setAgencyTechnicianAvailability([]);

      try {
        const response = await api.get(
          `/availability/technician/${selectedAgencyTechnician.technician_id}`,
        );

        setAgencyTechnicianAvailability(response.data);
      } catch (error) {
        console.error("Error loading agency technician availability:", error);

        setAgencyTechnicianAvailabilityError(
          "Unable to load this technician's weekly schedule.",
        );
      } finally {
        setAgencyTechnicianAvailabilityLoading(false);
      }
    };

    fetchAgencyTechnicianAvailability();
  }, [selectedAgencyTechnician]);

  // --------------------------------------------------
  // LOAD TECHNICIANS AND CATEGORIES
  // --------------------------------------------------

  const fetchDashboardData = async () => {
    setLoading(true);
    setError("");

    try {
      const [technicianResponse, categoryResponse, agencyResponse] =
        await Promise.all([
          api.get(`/technicians`),
          api.get(`/categories`),
          api.get(`/agencies`),
        ]);

      setTechnicians(
        Array.isArray(technicianResponse.data) ? technicianResponse.data : [],
      );

      setAgencies(
        Array.isArray(agencyResponse.data) ? agencyResponse.data : [],
      );

      setCategories(
        Array.isArray(categoryResponse.data) ? categoryResponse.data : [],
      );
    } catch (err) {
      console.error("Dashboard loading error:", err);

      setError(
        "Unable to load professionals. Please check that the backend is running and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------
  // LOAD CLIENT PROFILE
  // --------------------------------------------------

  const fetchProfile = async (openIfMissing = false) => {
    if (!token) return;

    setProfileLoading(true);
    setProfileError("");
    setProfileSuccess("");

    try {
      const response = await api.get(`/clients/my-profile`, authConfig);

      const data = response.data;

      const updatedProfile = {
        full_name: data.full_name || "",
        email: data.email || "",
        phone: data.phone || "",
        location: data.location || "",
        profile_photo: data.profile_photo || "",
      };

      setProfile(updatedProfile);
      setProfileExists(true);

      // Update user information displayed in the header.
      setUser((previousUser) => {
        const updatedUser = {
          ...(previousUser || {}),
          ...data,
        };

        sessionStorage.setItem("user", JSON.stringify(updatedUser));

        return updatedUser;
      });

      return true;
    } catch (err) {
      console.error("Profile loading error:", err);

      if (err.response?.status === 404) {
        // No client profile exists yet.
        // Keep any information obtained at login.
        setProfileExists(false);

        setProfile((previous) => ({
          full_name: previous.full_name || user?.full_name || user?.name || "",
          email: previous.email || user?.email || "",
          phone: previous.phone || user?.phone || "",
          location: previous.location || "",
        }));

        if (openIfMissing) {
          setProfileOpen(true);

          setProfileError(
            "Your client profile has not been completed. Fill in the details below to create it.",
          );
        }

        return false;
      }

      setProfileError(
        err.response?.data?.message ||
          "Unable to load your profile. Please try again.",
      );

      return false;
    } finally {
      setProfileLoading(false);
    }
  };

  // --------------------------------------------------
  // OPEN PROFILE EDITOR
  // --------------------------------------------------

  const openProfile = async () => {
    setProfileError("");
    setProfileSuccess("");
    setProfileOpen(true);

    await fetchProfile(true);
  };

  const closeProfile = () => {
    if (profileSaving) return;

    setProfileOpen(false);
    setProfileError("");
    setProfileSuccess("");
  };

  // --------------------------------------------------
  // PROFILE INPUT HANDLING
  // --------------------------------------------------

  const handleProfileChange = (event) => {
    const { name, value } = event.target;

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // --------------------------------------------------
  // CREATE OR UPDATE CLIENT PROFILE
  // --------------------------------------------------

  const saveProfile = async (event) => {
    event.preventDefault();

    setProfileError("");
    setProfileSuccess("");

    const full_name = profile.full_name.trim();
    const email = profile.email.trim().toLowerCase();
    const phone = profile.phone.trim();
    const clientLocation = profile.location.trim();

    if (!full_name || !email || !phone || !clientLocation) {
      setProfileError("Please complete all profile fields.");
      return;
    }

    setProfileSaving(true);

    try {
      const profileData = {
        full_name,
        email,
        phone,
        location: clientLocation,
      };

      let response;

      if (profileExists) {
        // Update the existing profile.
        response = await api.patch(`/clients/profile`, profileData, authConfig);
      } else {
        // Create a new client profile.
        response = await api.post(`/clients/profile`, profileData, authConfig);
      }

      const returnedData =
        response.data?.profile || response.data?.client || response.data || {};

      const updatedProfile = {
        full_name: returnedData.full_name || full_name,
        email: returnedData.email || email,
        phone: returnedData.phone || phone,
        location: returnedData.location || clientLocation,
      };

      setProfile(updatedProfile);
      setProfileExists(true);

      // Update the displayed user and saved login data.
      setUser((previousUser) => {
        const updatedUser = {
          ...(previousUser || {}),
          ...returnedData,
          ...updatedProfile,
        };

        sessionStorage.setItem("user", JSON.stringify(updatedUser));

        return updatedUser;
      });

      setProfileSuccess("Your profile has been saved successfully.");

      setSuccess("Your profile has been saved successfully.");

      // Close the modal after a successful save.
      setProfileOpen(false);
      setProfileError("");
    } catch (err) {
      console.error("Profile saving error:", err);

      if (err.response?.status === 401) {
        setProfileError("Your session has expired. Please log in again.");
      } else {
        setProfileError(
          err.response?.data?.message ||
            "Unable to save your profile. Please try again.",
        );
      }
    } finally {
      setProfileSaving(false);
    }
  };

  // --------------------------------------------------
  // LOAD SERVICE REQUESTS
  // --------------------------------------------------

  const fetchRequests = async () => {
    setRequestsLoading(true);
    setRequestError("");

    try {
      const response = await api.get(
        `/service-requests/my-requests`,
        authConfig,
      );

      setRequests(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error("Request loading error:", err);

      setRequestError(
        err.response?.data?.message ||
          "Unable to load your requests. Please try again.",
      );
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "requests") {
      fetchRequests();
    }
  }, [activeTab]);

  // --------------------------------------------------
  // OPEN REVIEW FORM
  // --------------------------------------------------

  const openReviewForm = (request) => {
    setSelectedReviewRequest(request);
    setReviewRating(5);
    setReviewComment("");
    setReviewError("");
    setReviewOpen(true);
  };

  // --------------------------------------------------
  // CLOSE REVIEW FORM
  // --------------------------------------------------

  const closeReviewForm = () => {
    if (reviewSubmitting) return;

    setReviewOpen(false);
    setSelectedReviewRequest(null);
    setReviewError("");
  };

  // --------------------------------------------------
  // SUBMIT REVIEW
  // --------------------------------------------------

  const submitReview = async (event) => {
    event.preventDefault();

    if (!selectedReviewRequest) return;

    if (!reviewRating || reviewRating < 1 || reviewRating > 5) {
      setReviewError("Please select a rating between 1 and 5 stars.");
      return;
    }

    setReviewSubmitting(true);
    setReviewError("");

    try {
      await api.post(
        `/reviews`,
        {
          request_id: selectedReviewRequest.request_id,
          rating: Number(reviewRating),
          comment: reviewComment.trim(),
        },
        authConfig,
      );

      setReviewOpen(false);
      setSelectedReviewRequest(null);
      setReviewRating(5);
      setReviewComment("");

      setSuccess("Your review has been submitted successfully.");
    } catch (err) {
      console.error("Review submission error:", err);

      setReviewError(
        err.response?.data?.message ||
          "Unable to submit your review. Please try again.",
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  // --------------------------------------------------
  // FILTER TECHNICIANS
  // --------------------------------------------------

  const filteredTechnicians = useMemo(() => {
    return technicians.filter((technician) => {
      const query = search.toLowerCase().trim();

      const selectedLocation = location.toLowerCase().trim();

      const name = (technician.full_name || "").toLowerCase();

      const profession = (technician.category_name || "").toLowerCase();

      const bio = (technician.bio || "").toLowerCase();

      const technicianLocation = (technician.location || "").toLowerCase();

      const matchesSearch =
        !query ||
        name.includes(query) ||
        profession.includes(query) ||
        bio.includes(query);

      const matchesLocation =
        !selectedLocation || technicianLocation.includes(selectedLocation);

      const matchesCategory =
        !category ||
        String(technician.category_id) === String(category) ||
        technician.category_name === category;

      return matchesSearch && matchesLocation && matchesCategory;
    });
  }, [technicians, search, location, category]);

  const verifiedAgencies = useMemo(() => {
    return agencies.filter((agency) => {
      const query = search.toLowerCase().trim();
      const selectedLocation = location.toLowerCase().trim();

      const name = (agency.company_name || "").toLowerCase();
      const description = (agency.description || "").toLowerCase();
      const county = (agency.county || "").toLowerCase();
      const address = (agency.address || "").toLowerCase();

      const matchesSearch =
        !query || name.includes(query) || description.includes(query);

      const matchesLocation =
        !selectedLocation ||
        county.includes(selectedLocation) ||
        address.includes(selectedLocation);

      return (
        Number(agency.is_verified) === 1 && matchesSearch && matchesLocation
      );
    });
  }, [agencies, search, location]);

  // --------------------------------------------------
  // SERVICE REQUEST MODAL
  // --------------------------------------------------

  const openRequestForm = (technician) => {
    setSelectedTechnician(technician);

    setDescription("");
    setAddress("");
    setServiceDate("");
    setServiceTime("");

    setTechnicianAvailability([]);
    setAvailabilityError("");

    setSuccess("");
    setRequestError("");
  };

  const openAgencyRequestForm = (agency) => {
    setSelectedAgency(agency);
    setSelectedTechnician(null);
    setSelectedAgencyTechnician(null);

    setDescription("");
    setAddress("");
    setServiceDate("");
    setServiceTime("");

    setSelectedServiceCategory("");

    setAgencySpecialisations([]);
    setAgencySpecialisationsError("");
    setAgencyTechnicians([]);
    setAgencyTechniciansError("");
    setAgencyTechnicianAvailability([]);
    setAgencyTechnicianAvailabilityError("");

    setAgencyAvailability(null);
    setAgencyAvailabilityLoading(false);
    setAgencyAvailabilityError("");

    setTechnicianAvailability([]);
    setAvailabilityError("");
  };

  const checkAgencyAvailability = async (categoryId) => {
    if (!selectedAgency || !categoryId) {
      setAgencyAvailability(null);
      return;
    }

    setAgencyAvailability(null);
    setAgencyAvailabilityError("");
    setAgencyAvailabilityLoading(true);

    try {
      const response = await api.get(
        `/agencies/technicians/${selectedAgency.agency_id}/availability`,
        {
          params: { category_id: categoryId },
        },
      );

      setAgencyAvailability(response.data);
    } catch (error) {
      console.error("Agency availability check failed:", error);

      setAgencyAvailabilityError(
        error.response?.data?.message ||
          "Unable to check this agency's technician availability.",
      );
    } finally {
      setAgencyAvailabilityLoading(false);
    }
  };

  const closeRequestForm = () => {
    if (submitting) return;

    setSelectedTechnician(null);
    setSelectedAgency(null);
    setRequestError("");
  };

  // --------------------------------------------------
  // SUBMIT SERVICE REQUEST
  // --------------------------------------------------

  const submitServiceRequest = async (event) => {
    event.preventDefault();

    if (submitting) return;

    if (!selectedTechnician && !selectedAgency) {
      setRequestError("Please select an agency or technician.");
      return;
    }

    // Validate agency booking
    if (selectedAgency) {
      if (!selectedServiceCategory) {
        setRequestError("Please select a service category.");
        return;
      }

      if (!selectedAgencyTechnician) {
        setRequestError("Please select a technician.");
        return;
      }

      if (agencyTechniciansLoading || agencyTechnicianAvailabilityLoading) {
        setRequestError("Please wait while we load technician availability.");
        return;
      }

      if (agencyTechniciansError || agencyTechnicianAvailabilityError) {
        setRequestError(
          "Unable to verify technician availability. Please try again.",
        );
        return;
      }

      const technicianStillAvailable = agencyTechnicians.some(
        (item) =>
          String(item.technician_id) ===
          String(selectedAgencyTechnician.technician_id),
      );

      if (!technicianStillAvailable) {
        setRequestError("Please select a valid agency technician.");
        return;
      }

      if (agencyTechnicianAvailability.length === 0) {
        setRequestError(
          "This technician has not configured their availability.",
        );
        return;
      }

      if (!agencyAvailableTimeSlots.includes(serviceTime)) {
        setRequestError("Please select a valid appointment time.");
        return;
      }

      const categoryExists = agencySpecialisations.some(
        (item) => String(item.category_id) === String(selectedServiceCategory),
      );

      if (!categoryExists) {
        setRequestError("Please select a valid service category.");
        return;
      }
    }

    // Validate required fields
    if (
      !description.trim() ||
      !address.trim() ||
      !serviceDate ||
      !serviceTime
    ) {
      setRequestError("Please complete all fields and select a service time.");
      return;
    }

    // Preserve independent technician validation
    if (
      selectedTechnician &&
      (availabilityLoading || technicianAvailability.length === 0)
    ) {
      setRequestError(
        "There is no confirmed availability for the selected date.",
      );
      return;
    }

    setSubmitting(true);
    setRequestError("");
    setSuccess("");

    try {
      const selectedCategoryName = selectedAgency
        ? agencySpecialisations.find(
            (item) =>
              String(item.category_id) === String(selectedServiceCategory),
          )?.category_name
        : null;

      const requestData = {
        service_description: selectedAgency
          ? `Service category: ${selectedCategoryName}\n\n${description.trim()}`
          : description.trim(),

        service_address: address.trim(),
        service_date: serviceDate,
        service_time: serviceTime,
      };

      if (selectedTechnician) {
        requestData.technician_id = selectedTechnician.technician_id;
      }

      if (selectedAgency) {
        requestData.agency_id = selectedAgency.agency_id;
        requestData.technician_id = selectedAgencyTechnician.technician_id;
        requestData.category_id = selectedServiceCategory;
      }

      await api.post("/service-requests", requestData, authConfig);

      // Reset form selections
      setSelectedTechnician(null);
      setSelectedAgency(null);
      setSelectedAgencyTechnician(null);
      setSelectedServiceCategory("");
      setAgencySpecialisations([]);
      setAgencyTechnicians([]);
      setAgencyTechnicianAvailability([]);
      setDescription("");
      setAddress("");
      setServiceDate("");
      setServiceTime("");
      setRequestError("");

      setSuccess("Your service request has been submitted successfully.");

      setActiveTab("requests");
      fetchRequests();
    } catch (err) {
      console.error("Service request error:", err);

      if (err.response?.status === 401) {
        setRequestError("Your session has expired. Please log in again.");
      } else {
        setRequestError(
          err.response?.data?.message ||
            "Unable to submit your request. Please try again.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // --------------------------------------------------
  // LOG OUT
  // --------------------------------------------------

  const handleLogout = () => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    navigate("/");
  };

  // --------------------------------------------------
  // DISPLAY NAME
  // --------------------------------------------------

  const displayName =
    user?.full_name || user?.name || profile.full_name || "Client";

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="client-dashboard">
      {/* HEADER */}
      <header className="client-header">
        <div className="client-header-inner">
          <Link to="/" className="client-brand" aria-label="ProQuire home">
            <img src={logo} alt="ProQuire" />
          </Link>

          <div className="client-header-right">
            <div className="client-user">
              <div className="client-avatar">
                {user?.profile_photo ? (
                  <img
                    src={getImageUrl(user.profile_photo, "profile_photos")}
                    alt="Client profile"
                  />
                ) : (
                  <User size={19} />
                )}
              </div>

              <div className="client-user-details">
                <span className="client-welcome">Welcome back,</span>
                <strong>{displayName}</strong>
              </div>
            </div>

            <div className="client-menu-wrapper">
              <button
                type="button"
                className="client-menu-toggle"
                onClick={() => setMenuOpen((previous) => !previous)}
                aria-expanded={menuOpen}
                aria-label="Open dashboard menu"
              >
                <Menu size={20} />
                <span>Menu</span>
                <ChevronDown size={16} />
              </button>

              {menuOpen && (
                <>
                  <button
                    type="button"
                    className="client-menu-backdrop"
                    aria-label="Close menu"
                    onClick={() => setMenuOpen(false)}
                  />

                  <div className="client-dropdown">
                    <Link
                      to="/"
                      className="client-dropdown-item"
                      onClick={() => setMenuOpen(false)}
                    >
                      <House size={17} />
                      Home
                    </Link>

                    <Link
                      to="/client/settings"
                      className="client-dropdown-item"
                      onClick={() => setMenuOpen(false)}
                    >
                      <User size={17} />
                      Settings
                    </Link>

                    <button
                      type="button"
                      className="client-dropdown-item client-dropdown-logout"
                      onClick={handleLogout}
                    >
                      <LogOut size={17} />
                      Log out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MAIN DASHBOARD */}

      <main className="client-main">
        {/* WELCOME BANNER */}

        <section className="client-welcome-banner">
          <div>
            <span className="client-eyebrow">YOUR PROQUIRE DASHBOARD</span>

            <h1>
              Find the right professional
              <br />
              <span>for your next job.</span>
            </h1>

            <p>
              Browse skilled technicians, compare their experience, and request
              the service you need.
            </p>

            {!profileExists && (
              <button
                type="button"
                className="client-header-button"
                onClick={openProfile}
                style={{ marginTop: "16px" }}
              >
                <Pencil size={17} />
                Complete Your Profile
              </button>
            )}
          </div>

          <div className="client-banner-icon">
            <Wrench size={60} />
          </div>
        </section>

        {/* DASHBOARD TABS */}

        <div className="client-tabs">
          <button
            className={activeTab === "find" ? "active" : ""}
            onClick={() => setActiveTab("find")}
            type="button"
          >
            <Search size={18} />
            Find Professionals
          </button>

          <button
            className={activeTab === "requests" ? "active" : ""}
            onClick={() => setActiveTab("requests")}
            type="button"
          >
            <ClipboardList size={18} />
            My Requests
          </button>
        </div>

        {/* SUCCESS MESSAGE */}

        {success && (
          <div className="client-success">
            <ShieldCheck size={19} />

            {success}

            <button
              type="button"
              onClick={() => setSuccess("")}
              aria-label="Dismiss message"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* FIND PROFESSIONALS */}

        {activeTab === "find" && (
          <>
            <section className="client-search-panel">
              <div className="client-search-heading">
                <div>
                  <h2>Find a professional</h2>

                  <p>Search by service, skill, or location.</p>
                </div>

                <button
                  className="client-refresh"
                  onClick={fetchDashboardData}
                  type="button"
                  title="Refresh professionals"
                >
                  <RefreshCw size={18} />
                </button>
              </div>

              <div className="client-search-fields">
                <label className="client-search-input">
                  <Search size={19} />

                  <input
                    type="text"
                    placeholder="What service do you need?"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>

                <label className="client-search-input">
                  <MapPin size={19} />

                  <input
                    type="text"
                    placeholder="Town or location"
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                  />
                </label>

                <select
                  className="client-category-select"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="">All categories</option>

                  {categories.map((item) => (
                    <option key={item.category_id} value={item.category_id}>
                      {item.category_name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="client-search-submit"
                  onClick={() => {
                    setSearch(search.trim());
                    setLocation(location.trim());
                  }}
                >
                  <Search size={18} />
                  Search
                </button>
              </div>
            </section>

            {/* PROFESSIONAL RESULTS */}

            <section className="client-results-section">
              <div className="client-results-heading">
                <div>
                  <h2>Available professionals</h2>

                  <p>
                    {loading
                      ? "Loading professionals..."
                      : `${filteredTechnicians.length} professional${
                          filteredTechnicians.length === 1 ? "" : "s"
                        } found`}
                  </p>
                </div>

                {(search || location || category) && (
                  <button
                    type="button"
                    className="client-clear-filters"
                    onClick={() => {
                      setSearch("");
                      setLocation("");
                      setCategory("");
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {error && (
                <div className="client-error">
                  {error}

                  <button type="button" onClick={fetchDashboardData}>
                    Try again
                  </button>
                </div>
              )}

              {loading ? (
                <div className="client-loading">
                  <div className="client-spinner" />
                  <p>Finding professionals for you...</p>
                </div>
              ) : filteredTechnicians.length === 0 &&
                verifiedAgencies.length === 0 ? (
                <div className="client-empty">
                  <div className="client-empty-icon">
                    <Search size={30} />
                  </div>

                  <h3>No professionals found</h3>

                  <p>Try another search term, category, or location.</p>

                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setLocation("");
                      setCategory("");
                    }}
                  >
                    View all professionals
                  </button>
                </div>
              ) : (
                <div className="client-technician-grid">
                  {filteredTechnicians.map((technician) => (
                    <article
                      className="client-technician-card"
                      key={technician.technician_id}
                    >
                      <div className="client-card-top">
                        <div className="client-technician-avatar">
                          {technician.profile_photo_url ||
                          technician.profile_photo ? (
                            <img
                              src={
                                technician.profile_photo_url ||
                                getImageUrl(
                                  technician.profile_photo,
                                  "profile_photos",
                                )
                              }
                              alt={technician.full_name}
                            />
                          ) : (
                            <User size={27} />
                          )}
                        </div>

                        <div className="client-verified">
                          <ShieldCheck size={15} />
                          Verified
                        </div>
                      </div>

                      <h3>{technician.full_name || "Professional"}</h3>

                      <span className="client-technician-category">
                        {technician.category_name || "Skilled Professional"}
                      </span>

                      <div className="client-card-meta">
                        <span>
                          <MapPin size={15} />

                          {technician.location || "Location not specified"}
                        </span>

                        <span>
                          <Briefcase size={15} />
                          {technician.years_experience ?? 0} years experience
                        </span>
                      </div>

                      <p className="client-technician-bio">
                        {technician.bio ||
                          "This professional has not added a description yet."}
                      </p>
                      {technician.portfolio?.length > 0 && (
                        <div className="client-portfolio-preview">
                          <h4>Recent work</h4>

                          <div className="client-portfolio-images">
                            {technician.portfolio.slice(0, 3).map((item) => (
                              <img
                                key={item.portfolio_id}
                                src={
                                  item.image_url ||
                                  getImageUrl(item.image_path, "portfolios")
                                }
                                alt={item.title}
                                title={item.title}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="client-card-footer">
                        <span className="client-rating">
                          <Star size={16} fill="currentColor" />

                          {Number(technician.review_count) > 0
                            ? `${Number(technician.average_rating).toFixed(1)} (${technician.review_count} reviews)`
                            : "No reviews yet"}
                        </span>

                        <div className="client-profile-card-actions">
                          <button
                            type="button"
                            className="client-view-profile-button"
                            onClick={() =>
                              setProfileToView({
                                type: "technician",
                                data: technician,
                              })
                            }
                          >
                            View Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => openRequestForm(technician)}
                          >
                            Request Service <ArrowRight size={16} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                  {verifiedAgencies.map((agency) => (
                    <article
                      className="client-technician-card"
                      key={`agency-${agency.agency_id}`}
                    >
                      <div className="client-card-top">
                        <div className="client-technician-avatar agency-avatar">
                          {agency.logo && (
                            <img
                              src={agency.logo}
                              alt={`${agency.company_name || "Agency"} logo`}
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                e.currentTarget.nextElementSibling.style.display =
                                  "flex";
                              }}
                            />
                          )}

                          <div
                            className="agency-avatar-fallback"
                            style={{ display: agency.logo ? "none" : "flex" }}
                          >
                            <ShieldCheck size={27} />
                          </div>
                        </div>

                        <div className="client-verified">
                          <ShieldCheck size={15} />
                          Verified Agency
                        </div>
                      </div>

                      <h3>{agency.company_name || "Professional Agency"}</h3>

                      <span className="client-technician-category">
                        Professional Agency
                      </span>

                      <div className="client-card-meta">
                        <span>
                          <MapPin size={15} />
                          {agency.county ||
                            agency.address ||
                            "Location not specified"}
                        </span>
                      </div>

                      <p className="client-technician-bio">
                        {agency.description ||
                          "This verified agency has not added a description yet."}
                      </p>

                      <div className="client-card-footer">
                        <span className="client-rating">
                          <ShieldCheck size={16} />
                          Verified Agency
                        </span>

                        <div className="client-profile-card-actions">
                          <button
                            type="button"
                            className="client-view-profile-button"
                            onClick={() =>
                              setProfileToView({ type: "agency", data: agency })
                            }
                          >
                            View Agency
                          </button>
                          <button
                            type="button"
                            onClick={() => openAgencyRequestForm(agency)}
                          >
                            Request Service <ArrowRight size={16} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* MY SERVICE REQUESTS */}

        {activeTab === "requests" && (
          <section className="client-requests-section">
            <div className="client-results-heading">
              <div>
                <h2>My service requests</h2>

                <p>Track the services you've requested.</p>
              </div>

              <button
                type="button"
                className="client-refresh"
                onClick={fetchRequests}
              >
                <RefreshCw size={18} />
              </button>
            </div>

            {requestError && <div className="client-error">{requestError}</div>}

            {requestsLoading ? (
              <div className="client-loading">
                <div className="client-spinner" />
                <p>Loading your requests...</p>
              </div>
            ) : requests.length === 0 ? (
              <div className="client-empty">
                <div className="client-empty-icon">
                  <ClipboardList size={30} />
                </div>

                <h3>No service requests yet</h3>

                <p>
                  Once you request a professional, your requests will appear
                  here.
                </p>

                <button type="button" onClick={() => setActiveTab("find")}>
                  Find a professional
                </button>
              </div>
            ) : (
              <div className="client-request-list">
                {requests.map((request) => (
                  <article
                    className="client-request-card"
                    key={request.request_id}
                  >
                    <div className="client-request-icon">
                      <Wrench size={22} />
                    </div>

                    <div className="client-request-details">
                      <h3>{request.service_description}</h3>

                      <p>
                        <MapPin size={15} />
                        {request.service_address}
                      </p>

                      <p>
                        <CalendarDays size={15} />

                        {request.service_date
                          ? new Date(request.service_date).toLocaleDateString()
                          : "Date not specified"}
                      </p>

                      {request.service_time && (
                        <p>
                          <CalendarDays size={15} />
                          Appointment time:{" "}
                          {formatTime(String(request.service_time).slice(0, 5))}
                        </p>
                      )}

                      <span className="client-request-technician">
                        {request.agency ? "Agency: " : "Technician: "}
                        {request.agency ||
                          request.technician_name ||
                          "Not assigned yet"}
                      </span>

                      {/* TECHNICIAN CONTACT DETAILS
                          Visible only after acceptance */}

                      {String(request.request_status || "").toLowerCase() ===
                        "accepted" && (
                        <div className="client-technician-contact">
                          <h4>
                            <ShieldCheck size={17} />
                            Technician contact details
                          </h4>

                          {request.technician_phone ? (
                            <p>
                              <Phone size={16} />

                              <a href={`tel:${request.technician_phone}`}>
                                {request.technician_phone}
                              </a>
                            </p>
                          ) : (
                            <p>
                              <Phone size={16} />
                              Phone number not available
                            </p>
                          )}

                          {request.technician_email ? (
                            <p>
                              <Mail size={16} />

                              <a href={`mailto:${request.technician_email}`}>
                                {request.technician_email}
                              </a>
                            </p>
                          ) : (
                            <p>
                              <Mail size={16} />
                              Email address not available
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="client-request-status">
                      <span
                        className={`request-status ${(
                          request.request_status || "pending"
                        )
                          .toLowerCase()
                          .replace(/\s+/g, "-")}`}
                      >
                        {request.request_status || "Pending"}
                      </span>

                      {String(request.request_status || "").toLowerCase() ===
                        "completed" &&
                        Number(request.has_review) !== 1 && (
                          <button
                            type="button"
                            className="client-review-button"
                            onClick={() => openReviewForm(request)}
                          >
                            <Star size={16} />
                            Leave a Review
                          </button>
                        )}

                      {String(request.request_status || "").toLowerCase() ===
                        "completed" &&
                        Number(request.has_review) === 1 && (
                          <span className="client-review-submitted">
                            <Star size={15} fill="currentColor" />
                            Review submitted
                          </span>
                        )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* FOOTER */}

      <footer className="client-footer">
        <img src={logo} alt="ProQuire" />

        <span>Connecting clients with skilled professionals.</span>

        <span>© 2026 ProQuire</span>
      </footer>

      {/* ==========================================
          EDIT / COMPLETE CLIENT PROFILE MODAL
      ========================================== */}

      {profileOpen && (
        <div className="client-modal-overlay" onClick={closeProfile}>
          <div
            className="client-request-modal client-profile-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="client-modal-heading">
              <div>
                <span className="client-eyebrow">ACCOUNT SETTINGS</span>

                <h2>
                  {profileExists
                    ? "Edit your profile"
                    : "Complete your profile"}
                </h2>

                <p>Update your personal and contact details.</p>
              </div>

              <button
                type="button"
                className="client-modal-close"
                onClick={closeProfile}
                disabled={profileSaving}
                aria-label="Close profile editor"
              >
                <X size={21} />
              </button>
            </div>

            {/* PROFILE ERROR */}

            {profileError && <div className="client-error">{profileError}</div>}

            {/* PROFILE SUCCESS */}

            {profileSuccess && (
              <div className="client-success">
                <ShieldCheck size={18} />
                {profileSuccess}
              </div>
            )}

            {/* PROFILE FORM */}

            {profileLoading ? (
              <div className="client-loading">
                <div className="client-spinner" />
                <p>Loading your profile...</p>
              </div>
            ) : (
              <form className="client-request-form" onSubmit={saveProfile}>
                <label>
                  Full name
                  <div className="client-profile-input">
                    <User size={18} />

                    <input
                      type="text"
                      name="full_name"
                      placeholder="Your full name"
                      value={profile.full_name}
                      onChange={handleProfileChange}
                      required
                      maxLength={100}
                    />
                  </div>
                </label>

                <label>
                  Email address
                  <div className="client-profile-input">
                    <Mail size={18} />

                    <input
                      type="email"
                      name="email"
                      placeholder="Your email address"
                      value={profile.email}
                      onChange={handleProfileChange}
                      required
                      maxLength={255}
                    />
                  </div>
                </label>

                <label>
                  Phone number
                  <div className="client-profile-input">
                    <Phone size={18} />

                    <input
                      type="tel"
                      name="phone"
                      placeholder="Your phone number"
                      value={profile.phone}
                      onChange={handleProfileChange}
                      required
                      maxLength={30}
                    />
                  </div>
                </label>

                <label>
                  Location
                  <div className="client-profile-input">
                    <MapPinned size={18} />

                    <input
                      type="text"
                      name="location"
                      placeholder="Town or area"
                      value={profile.location}
                      onChange={handleProfileChange}
                      required
                      maxLength={255}
                    />
                  </div>
                </label>

                <div className="client-modal-actions">
                  <button
                    type="button"
                    className="client-cancel-button"
                    onClick={closeProfile}
                    disabled={profileSaving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="client-submit-request"
                    disabled={profileSaving}
                  >
                    <Save size={17} />

                    {profileSaving
                      ? "Saving..."
                      : profileExists
                        ? "Save Changes"
                        : "Complete Profile"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==========================================
    REVIEW MODAL
========================================== */}

      {reviewOpen && selectedReviewRequest && (
        <div className="client-modal-overlay" onClick={closeReviewForm}>
          <div
            className="client-request-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="client-modal-heading">
              <div>
                <span className="client-eyebrow">SERVICE COMPLETED</span>

                <h2>Leave a review</h2>

                <p>
                  Share your experience with{" "}
                  <strong>
                    {selectedReviewRequest.technician_name || "your technician"}
                  </strong>
                  .
                </p>
              </div>

              <button
                type="button"
                className="client-modal-close"
                onClick={closeReviewForm}
                disabled={reviewSubmitting}
                aria-label="Close review form"
              >
                <X size={21} />
              </button>
            </div>

            {reviewError && <div className="client-error">{reviewError}</div>}

            <form className="client-request-form" onSubmit={submitReview}>
              <label>
                Your rating
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                    marginTop: "4px",
                  }}
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`${star} star${star === 1 ? "" : "s"}`}
                      style={{
                        border: "none",
                        background: "transparent",
                        padding: "3px",
                        cursor: "pointer",
                        color: star <= reviewRating ? "#f59e0b" : "#cbd5e1",
                      }}
                    >
                      <Star
                        size={30}
                        fill={star <= reviewRating ? "currentColor" : "none"}
                      />
                    </button>
                  ))}
                </div>
              </label>

              <label>
                Comment
                <textarea
                  rows="5"
                  placeholder="Tell us about your experience..."
                  value={reviewComment}
                  onChange={(event) => setReviewComment(event.target.value)}
                  maxLength={1000}
                />
              </label>

              <div className="client-modal-actions">
                <button
                  type="button"
                  className="client-cancel-button"
                  onClick={closeReviewForm}
                  disabled={reviewSubmitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="client-submit-request"
                  disabled={reviewSubmitting}
                >
                  <Send size={17} />

                  {reviewSubmitting ? "Submitting..." : "Submit Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================
          SERVICE REQUEST MODAL
      ========================================== */}

      {(selectedTechnician || selectedAgency) && (
        <div className="client-modal-overlay" onClick={closeRequestForm}>
          <div
            className="client-request-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="client-modal-heading">
              <div>
                <span className="client-eyebrow">HIRE A PROFESSIONAL</span>

                <h2>Request a service</h2>

                <p>
                  Send a request to{" "}
                  <strong>
                    {selectedAgency?.company_name ||
                      selectedTechnician?.full_name}
                  </strong>
                  .
                </p>
              </div>

              <button
                type="button"
                className="client-modal-close"
                onClick={closeRequestForm}
                disabled={submitting}
                aria-label="Close form"
              >
                <X size={21} />
              </button>
            </div>

            {requestError && <div className="client-error">{requestError}</div>}

            <form
              className="client-request-form"
              onSubmit={submitServiceRequest}
            >
              {selectedAgency && (
                <>
                  <div className="client-form-group">
                    <label htmlFor="agency-service-category">
                      Select the service you need
                    </label>

                    {agencySpecialisationsLoading ? (
                      <p>Loading agency services...</p>
                    ) : agencySpecialisationsError ? (
                      <div className="client-error">
                        {agencySpecialisationsError}
                      </div>
                    ) : agencySpecialisations.length === 0 ? (
                      <p>
                        This agency currently has no verified services
                        available.
                      </p>
                    ) : (
                      <select
                        id="agency-service-category"
                        value={selectedServiceCategory}
                        onChange={(event) => {
                          setSelectedServiceCategory(event.target.value);
                          setSelectedAgencyTechnician(null);
                          setAgencyTechnicianAvailability([]);
                          setServiceDate("");
                          setServiceTime("");
                          setRequestError("");
                        }}
                        required
                      >
                        <option value="">Choose a service</option>

                        {agencySpecialisations.map((item) => (
                          <option
                            key={item.category_id}
                            value={item.category_id}
                          >
                            {item.category_name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {selectedServiceCategory && (
                    <div className="client-form-group">
                      <label htmlFor="agency-technician">
                        Select a technician
                      </label>

                      {agencyTechniciansLoading ? (
                        <p>Loading available technicians...</p>
                      ) : agencyTechniciansError ? (
                        <div className="client-error">
                          {agencyTechniciansError}
                        </div>
                      ) : agencyTechnicians.length === 0 ? (
                        <p>
                          No verified technicians are currently available for
                          this service.
                        </p>
                      ) : (
                        <select
                          id="agency-technician"
                          value={selectedAgencyTechnician?.technician_id || ""}
                          onChange={(event) => {
                            const technician = agencyTechnicians.find(
                              (item) =>
                                String(item.technician_id) ===
                                event.target.value,
                            );

                            setSelectedAgencyTechnician(technician || null);
                            setServiceDate("");
                            setServiceTime("");
                            setAgencyTechnicianAvailability([]);
                            setRequestError("");
                          }}
                          required
                        >
                          <option value="">Choose a technician</option>

                          {agencyTechnicians.map((technician) => (
                            <option
                              key={technician.technician_id}
                              value={technician.technician_id}
                            >
                              {technician.full_name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </>
              )}
              {selectedAgencyTechnician && (
                <div className="client-availability-section">
                  <label>Technician's weekly schedule</label>

                  {agencyTechnicianAvailabilityLoading ? (
                    <p>Loading weekly schedule...</p>
                  ) : agencyTechnicianAvailabilityError ? (
                    <div className="client-error">
                      {agencyTechnicianAvailabilityError}
                    </div>
                  ) : agencyTechnicianAvailability.length === 0 ? (
                    <p>
                      This technician has not set a weekly availability
                      schedule.
                    </p>
                  ) : (
                    <div className="agency-weekly-schedule">
                      {agencyTechnicianAvailability.map((item) => (
                        <div
                          className="agency-schedule-row"
                          key={item.availability_id}
                        >
                          <strong>{item.available_day}</strong>

                          <span>
                            {formatTime(item.available_from)} –{" "}
                            {formatTime(item.available_to)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <label>
                Service description
                <textarea
                  rows="4"
                  placeholder="Describe the work you need done..."
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  required
                />
              </label>

              <label>
                Service address
                <input
                  type="text"
                  placeholder="Where should the service be performed?"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  required
                />
              </label>

              {selectedAgency ? (
                selectedAgencyTechnician && (
                  <div className="client-form-group">
                    <label>Choose your preferred service date</label>

                    {agencyTechnicianAvailabilityLoading ? (
                      <p>Loading available dates...</p>
                    ) : agencyTechnicianAvailabilityError ? (
                      <div className="client-error">
                        {agencyTechnicianAvailabilityError}
                      </div>
                    ) : agencyTechnicianAvailability.length === 0 ? (
                      <p>This technician has no working days configured.</p>
                    ) : (
                      <div className="agency-calendar">
                        <div className="agency-calendar-header">
                          <button
                            type="button"
                            onClick={() =>
                              setCalendarMonth(
                                new Date(
                                  calendarMonth.getFullYear(),
                                  calendarMonth.getMonth() - 1,
                                  1,
                                ),
                              )
                            }
                            aria-label="Previous month"
                          >
                            ‹
                          </button>

                          <strong>
                            {calendarMonth.toLocaleDateString("en-US", {
                              month: "long",
                              year: "numeric",
                            })}
                          </strong>

                          <button
                            type="button"
                            onClick={() =>
                              setCalendarMonth(
                                new Date(
                                  calendarMonth.getFullYear(),
                                  calendarMonth.getMonth() + 1,
                                  1,
                                ),
                              )
                            }
                            aria-label="Next month"
                          >
                            ›
                          </button>
                        </div>

                        <div className="agency-calendar-grid">
                          {[
                            "Sun",
                            "Mon",
                            "Tue",
                            "Wed",
                            "Thu",
                            "Fri",
                            "Sat",
                          ].map((day) => (
                            <div className="agency-calendar-weekday" key={day}>
                              {day}
                            </div>
                          ))}

                          {getCalendarDays(calendarMonth).map((date) => {
                            const dateKey = getLocalDateString(date);
                            const today = getLocalDateString(new Date());
                            const isCurrentMonth =
                              date.getMonth() === calendarMonth.getMonth();
                            const isPastDate = dateKey < today;
                            const isWorkingDay = isTechnicianWorkingOnDate(
                              date,
                              agencyTechnicianAvailability,
                            );

                            const disabled =
                              !isCurrentMonth || isPastDate || !isWorkingDay;

                            return (
                              <button
                                type="button"
                                key={dateKey}
                                disabled={disabled}
                                className={`agency-calendar-day ${
                                  serviceDate === dateKey ? "selected" : ""
                                } ${!isCurrentMonth ? "outside-month" : ""}`}
                                onClick={() => {
                                  setServiceDate(dateKey);
                                  setServiceTime("");
                                  setRequestError("");
                                }}
                              >
                                {date.getDate()}
                              </button>
                            );
                          })}
                        </div>

                        <p className="agency-calendar-note">
                          Only the technician's working days can be selected.
                        </p>
                      </div>
                    )}
                  </div>
                )
              ) : (
                <label>
                  Preferred service date
                  <input
                    type="date"
                    min={getLocalDateString(new Date())}
                    value={serviceDate}
                    onChange={(event) => {
                      setServiceDate(event.target.value);
                      setServiceTime("");
                      setRequestError("");
                    }}
                    required
                  />
                </label>
              )}

              {/* AVAILABLE APPOINTMENT TIMES */}

              {selectedTechnician && serviceDate && (
                <div className="client-availability-section">
                  <label>Available appointment times</label>

                  {availabilityLoading ? (
                    <p>Checking technician availability...</p>
                  ) : availabilityError ? (
                    <div className="client-error">{availabilityError}</div>
                  ) : (
                    <>
                      {technicianAvailability.length > 0 && (
                        <>
                          <p>Select a 30-minute appointment start time:</p>

                          <select
                            value={serviceTime}
                            onChange={(event) => {
                              setServiceTime(event.target.value);

                              setRequestError("");
                            }}
                            required
                          >
                            <option value="">Choose an available time</option>

                            {generateTimeSlots(technicianAvailability).map(
                              (time) => (
                                <option key={time} value={time}>
                                  {formatTime(time)}
                                </option>
                              ),
                            )}
                          </select>

                          {generateTimeSlots(technicianAvailability).length ===
                            0 && (
                            <p>
                              No appointment slots are available for this date.
                            </p>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {selectedAgency && selectedAgencyTechnician && serviceDate && (
                <div className="client-availability-section">
                  <label>Available appointment times</label>

                  {agencyTechnicianAvailabilityLoading ? (
                    <p>Checking appointment times...</p>
                  ) : agencyTechnicianAvailabilityError ? (
                    <div className="client-error">
                      {agencyTechnicianAvailabilityError}
                    </div>
                  ) : agencyAvailableTimeSlots.length === 0 ? (
                    <p>No appointment times are available on this date.</p>
                  ) : (
                    <>
                      <p>Select a 30-minute appointment start time:</p>

                      <select
                        value={serviceTime}
                        onChange={(event) => {
                          setServiceTime(event.target.value);
                          setRequestError("");
                        }}
                        required
                      >
                        <option value="">Choose an available time</option>

                        {agencyAvailableTimeSlots.map((time) => (
                          <option key={time} value={time}>
                            {formatTime(time)}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              )}

              {/* REQUEST FORM ACTIONS */}

              <div className="client-modal-actions">
                <button
                  type="button"
                  className="client-cancel-button"
                  onClick={closeRequestForm}
                  disabled={submitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="client-submit-request"
                  disabled={
                    submitting ||
                    availabilityLoading ||
                    !serviceDate ||
                    !serviceTime ||
                    (selectedAgency && !selectedAgencyTechnician) ||
                    (selectedAgency && agencyTechnicianAvailabilityLoading) ||
                    (selectedTechnician &&
                      technicianAvailability.length === 0) ||
                    (selectedAgency && !selectedServiceCategory)
                  }
                >
                  {submitting ? "Submitting..." : "Submit Service Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TECHNICIAN / AGENCY PROFILE DETAILS */}
      {profileToView && (
        <div
          className="client-profile-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setProfileToView(null);
          }}
        >
          <section
            className="client-profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-profile-title"
          >
            <header className="client-profile-modal-header">
              <div>
                <span className="client-profile-eyebrow">
                  {profileToView.type === "technician"
                    ? "Verified professional"
                    : "Verified agency"}
                </span>
                <h2 id="client-profile-title">
                  {profileToView.type === "technician"
                    ? profileToView.data.full_name || "Professional"
                    : profileToView.data.company_name || "Professional Agency"}
                </h2>
              </div>
              <button
                type="button"
                className="client-profile-close"
                aria-label="Close profile"
                onClick={() => setProfileToView(null)}
              >
                <X size={22} />
              </button>
            </header>

            <div className="client-profile-modal-body">
              <div className="client-profile-summary">
                <div className="client-profile-large-avatar">
                  {profileToView.type === "technician" &&
                  (profileToView.data.profile_photo_url ||
                    profileToView.data.profile_photo) ? (
                    <img
                      src={
                        profileToView.data.profile_photo_url ||
                        getImageUrl(profileToView.data.profile_photo)
                      }
                      alt={profileToView.data.full_name || "Technician"}
                    />
                  ) : profileToView.type === "agency" &&
                    profileToView.data.logo ? (
                    <>
                      <img
                        src={profileToView.data.logo}
                        alt={`${profileToView.data.company_name || "Agency"} logo`}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          e.currentTarget.nextElementSibling.style.display =
                            "flex";
                        }}
                      />

                      <div
                        className="client-agency-logo-fallback"
                        style={{ display: "none" }}
                      >
                        <ShieldCheck size={38} />
                      </div>
                    </>
                  ) : (
                    <ShieldCheck size={38} />
                  )}
                </div>
                <div>
                  <span className="client-profile-verified">
                    <ShieldCheck size={15} /> Verified
                  </span>
                  <p>
                    {profileToView.type === "technician"
                      ? profileToView.data.category_name ||
                        "Skilled Professional"
                      : "Professional Agency"}
                  </p>
                </div>
              </div>

              <section className="client-profile-section">
                <h3>About</h3>
                <p>
                  {profileToView.type === "technician"
                    ? profileToView.data.bio ||
                      "No biography has been added yet."
                    : profileToView.data.description ||
                      "This agency has not added an about description yet."}
                </p>
              </section>

              <div className="client-profile-facts">
                <div>
                  <MapPin size={17} />
                  <span>
                    <strong>Location</strong>
                    {profileToView.type === "technician"
                      ? profileToView.data.location || "Not provided"
                      : profileToView.data.county ||
                        profileToView.data.address ||
                        "Not provided"}
                  </span>
                </div>
                {profileToView.type === "technician" && (
                  <>
                    <div>
                      <Briefcase size={17} />
                      <span>
                        <strong>Experience</strong>
                        {profileToView.data.years_experience ?? 0} years
                      </span>
                    </div>
                    <div>
                      <Star size={17} />
                      <span>
                        <strong>Reviews</strong>
                        {Number(profileToView.data.review_count) > 0
                          ? `${Number(profileToView.data.average_rating).toFixed(1)} / 5 (${profileToView.data.review_count} reviews)`
                          : "No reviews yet"}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <section className="client-profile-section">
                <h3>Contact</h3>
                <div className="client-profile-contact-list">
                  {profileToView.data.email ? (
                    <a href={`mailto:${profileToView.data.email}`}>
                      <Mail size={17} />
                      {profileToView.data.email}
                    </a>
                  ) : (
                    <p>
                      <Mail size={17} />
                      Email not provided
                    </p>
                  )}
                  {profileToView.data.phone ? (
                    <a href={`tel:${profileToView.data.phone}`}>
                      <Phone size={17} />
                      {profileToView.data.phone}
                    </a>
                  ) : (
                    <p>
                      <Phone size={17} />
                      Phone number not provided
                    </p>
                  )}
                </div>
              </section>

              {Array.isArray(profileToView.data.portfolio) &&
                profileToView.data.portfolio.length > 0 && (
                  <section className="client-profile-section">
                    <h3>Portfolio / Recent work</h3>
                    <div className="client-profile-portfolio">
                      {profileToView.data.portfolio.map((item, index) => (
                        <article key={item.portfolio_id || index}>
                          {item.image_path && (
                            <img
                              src={
                                item.image_url || getImageUrl(item.image_path)
                              }
                              alt={item.title || "Project"}
                            />
                          )}
                          <div>
                            <strong>{item.title || "Project"}</strong>
                            {item.project_description && (
                              <p>{item.project_description}</p>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
            </div>

            <footer className="client-profile-modal-actions">
              <button
                type="button"
                className="client-cancel-button"
                onClick={() => setProfileToView(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="client-submit-request"
                onClick={() => {
                  const selected = profileToView;
                  setProfileToView(null);
                  if (selected.type === "technician")
                    openRequestForm(selected.data);
                  else openAgencyRequestForm(selected.data);
                }}
              >
                Request Service <ArrowRight size={16} />
              </button>
            </footer>
          </section>
        </div>
      )}

      <style>{`
        .client-profile-card-actions{display:flex;gap:10px;width:100%;flex-wrap:wrap}
        .client-profile-card-actions>button{flex:1 1 130px;justify-content:center}
        .client-profile-card-actions .client-view-profile-button{background:#fff;color:#175bd7;border:1px solid #175bd7}
        .client-profile-overlay{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(15,23,42,.62)}
        .client-profile-modal{width:min(720px,100%);max-height:88vh;overflow:hidden;display:flex;flex-direction:column;background:#fff;border-radius:18px;box-shadow:0 24px 80px rgba(0,0,0,.25)}
        .client-profile-modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:22px 26px;border-bottom:1px solid #e8edf5}
        .client-profile-modal-header h2{margin:5px 0 0;color:#14213d}
        .client-profile-eyebrow{color:#07845f;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
        .client-profile-close{display:grid;place-items:center;width:38px;height:38px;border:0;border-radius:9px;background:#f1f5f9;color:#334155;cursor:pointer}
        .client-profile-modal-body{padding:24px 26px;overflow-y:auto}
        .client-profile-summary{display:flex;align-items:center;gap:16px;margin-bottom:24px}
        .client-profile-large-avatar{width:76px;height:76px;flex:0 0 76px;display:grid;place-items:center;overflow:hidden;border-radius:16px;background:#edf3ff;color:#2162d5}
        .client-profile-large-avatar img{width:100%;height:100%;object-fit:cover}
        .client-profile-verified{display:inline-flex;align-items:center;gap:6px;color:#07845f;font-weight:700}
        .client-profile-summary p{margin:7px 0 0;color:#175bd7;font-weight:700}
        .client-profile-section{margin-top:22px}
        .client-profile-section h3{margin:0 0 10px;color:#17243b}
        .client-profile-section>p{margin:0;color:#64748b;line-height:1.7;white-space:pre-wrap}
        .client-profile-facts{display:flex;flex-wrap:wrap;gap:12px;padding:16px;border-radius:12px;background:#f7f9fc}
        .client-profile-facts>div{display:flex;align-items:flex-start;gap:9px;min-width:150px;color:#64748b}
        .client-profile-facts svg{color:#2162d5;flex:0 0 auto;margin-top:2px}
        .client-profile-facts span{display:grid;gap:4px}
        .client-profile-facts strong{color:#26364f;font-size:13px}
        .client-profile-contact-list{display:grid;gap:10px}
        .client-profile-contact-list a,.client-profile-contact-list p{display:flex;align-items:center;gap:9px;margin:0;color:#175bd7;text-decoration:none;overflow-wrap:anywhere}
        .client-profile-contact-list p{color:#64748b}
        .client-profile-portfolio{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}
        .client-profile-portfolio article{overflow:hidden;border:1px solid #e7edf5;border-radius:12px}
        .client-profile-portfolio img{display:block;width:100%;height:150px;object-fit:cover;background:#f1f5f9}
        .client-profile-portfolio article>div{padding:12px}
        .client-profile-portfolio strong{color:#26364f}
        .client-profile-portfolio p{margin:6px 0 0;color:#64748b;line-height:1.5}
        .client-profile-modal-actions{display:flex;justify-content:flex-end;gap:10px;padding:16px 26px;border-top:1px solid #e8edf5}
        @media(max-width:560px){.client-profile-overlay{padding:10px}.client-profile-modal-header,.client-profile-modal-body{padding-left:18px;padding-right:18px}.client-profile-modal-actions{padding:14px 18px}.client-profile-modal-actions button{flex:1}}
      `}</style>
    </div>
  );
}

export default ClientDashboard;
