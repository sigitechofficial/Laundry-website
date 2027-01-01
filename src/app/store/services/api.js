"use client";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { BASE_URL } from "../../../../utilities/URL";
import { signInQueryFn } from "../../../../utilities/installId";
import { firebaseProjectId } from "../../../../utilities/firebase";

// Every call that registers this browser's push token (dvToken) names the Firebase project
// the token belongs to, so the backend sends through that project.
const PUSH_TOKEN_PROJECT = { firebaseProjectId };

export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
    credentials: "include",
    // Add timeout to prevent hanging requests
    timeout: 10000, // 10 seconds timeout
    prepareHeaders: (headers, { getState }) => {
      // Get access token from localStorage
      if (typeof window !== "undefined") {
        const token = localStorage.getItem("accessToken");
        if (token) {
          headers.set("Authorization", `Bearer ${token}`);
          // Signed-in endpoints (createBooking, payments, saved cards) use the backend's
          // validateAccessToken, which reads the cookie or this header but not Bearer.
          // Browsers that block third-party cookies (Safari/iPhone, incognito) never
          // send the cookie, so without this header payment failed with "Access Denied".
          headers.set("accesstoken", token);
        }
      }
      return headers;
    },
  }),
  tagTypes: ['Profile', 'Orders', 'RecurringPlans'], // Define cache tags
  endpoints: (builder) => ({
    // Sign-in endpoints carry this browser's deviceId (utilities/installId.js): the
    // backend keys the session by it. dvToken stays optional (push address only), and
    // firebaseProjectId names the Firebase project that token belongs to.
    userLogin: builder.mutation({
      queryFn: signInQueryFn("customer/loginUser", PUSH_TOKEN_PROJECT),
      invalidatesTags: ['Profile'], // Invalidate profile cache on login
    }),
    resetPassword: builder.mutation({
      query: (body) => ({
        url: "customer/forgetPasswordRequest",
        method: "POST",
        body,
      }),
    }),
    verifyOTP: builder.mutation({
      query: (body) => ({
        url: "customer/verifyOTPforPassword",
        method: "POST",
        body,
      }),
    }),
    resendOTP: builder.mutation({
      query: (body) => ({
        url: "customer/resendOTP",
        method: "POST",
        body,
      }),
    }),
    changePasswordReset: builder.mutation({
      query: (body) => ({
        url: "customer/changePasswordOTP",
        method: "POST",
        body,
      }),
    }),
    registerUser: builder.mutation({
      queryFn: signInQueryFn("customer/registerCustomer", PUSH_TOKEN_PROJECT),
    }),
    verifyOTPRegister: builder.mutation({
      queryFn: signInQueryFn("customer/verifyOTpSignUp", PUSH_TOKEN_PROJECT),
    }),

    getProfile: builder.query({
      query: (userId) => ({
        url: `customer/getUserProfile`,
        method: "GET",
      }),
      keepUnusedDataFor: 0, // Don't cache unused data
      providesTags: (result, error, userId) => [{ type: 'Profile', id: userId }], // Tag with userId for proper cache invalidation
    }),

    updateProfile: builder.mutation({
      query: (body) => ({
        url: "customer/updateUserProfile",
        method: "PATCH",
        body,
      }),
    }),

    changePassword: builder.mutation({
      query: (body) => ({
        url: "customer/changePassword",
        method: "PATCH",
        body,
      }),
    }),

    deleteAccount: builder.mutation({
      query: (body) => ({
        url: "customer/deleteAccount",
        method: "POST",
        body,
      }),
    }),

    getAccountDeletionReasons: builder.query({
      query: () => ({
        url: "customer/accountDeletionReasons",
        method: "GET",
      }),
    }),

    getServices: builder.query({
      query: (params) => {
        const searchParams = new URLSearchParams();
        if (params?.lat !== undefined && params?.lat !== null && params?.lat !== "") {
          searchParams.set("lat", params.lat);
        }
        if (params?.lng !== undefined && params?.lng !== null && params?.lng !== "") {
          searchParams.set("lng", params.lng);
        }
        if (params?.zoneId) {
          searchParams.set("zoneId", params.zoneId);
        }
        const query = searchParams.toString();
        return {
          url: `customer/allServices${query ? `?${query}` : ""}`,
          method: "GET",
        };
      },
      keepUnusedDataFor: 30,
    }),
    getServiceById: builder.query({
      query: (id) => ({
        url: `customer/serviceDetail/${id}`,
        method: "GET",
      }),
    }),

    // Home page banners managed in the admin panel (placement Website or Both).
    getWebBanners: builder.query({
      query: () => ({
        url: "customer/getBanners?platform=web&showOnHome=true",
        method: "GET",
      }),
    }),

    getServiceDetails: builder.query({
      query: (params) => {
        const lat = params?.lat;
        const lng = params?.lng;
        const searchParams = new URLSearchParams();
        if (lat !== undefined && lat !== null && lat !== "") {
          searchParams.set("lat", lat);
        }
        if (lng !== undefined && lng !== null && lng !== "") {
          searchParams.set("lng", lng);
        }
        const query = searchParams.toString();
        return {
          url: `customer/serviceDetail${query ? `?${query}` : ""}`,
          method: "GET",
        };
      },
    }),

    getAddOnServices: builder.query({
      query: ({ lat, lng } = {}) => ({
        url: `customer/addOnServices${lat && lng ? `?lat=${lat}&lng=${lng}` : ""}`,
        method: "GET",
      }),
    }),

    getServiceWithPreferenceDetails: builder.query({
      query: (arg) => {
        const serviceId = typeof arg === "object" && arg != null ? arg.serviceId : arg;
        const searchParams = new URLSearchParams();
        if (arg && typeof arg === "object") {
          if (arg.lat !== undefined && arg.lat !== null && arg.lat !== "") {
            searchParams.set("lat", arg.lat);
          }
          if (arg.lng !== undefined && arg.lng !== null && arg.lng !== "") {
            searchParams.set("lng", arg.lng);
          }
          if (arg.zoneId) searchParams.set("zoneId", arg.zoneId);
        }
        const query = searchParams.toString();
        return {
          url: `customer/getAllServiceWithPreferenceDetails/${serviceId}${query ? `?${query}` : ""}`,
          method: "GET",
        };
      },
    }),

    createBooking: builder.mutation({
      query: (body) => ({
        url: "customer/createBooking",
        method: "POST",
        body,
      }),
      invalidatesTags: ['Orders'],
    }),
    // "Collect from Outside" photos (FormData, field "images"): returns data.imageUrls
    // for createBooking.collectionImageUrls. Longer timeout: a photo on mobile data.
    uploadCollectionImages: builder.mutation({
      query: (formData) => ({
        url: "customer/uploadCollectionImages",
        method: "POST",
        body: formData,
        timeout: 60000,
      }),
    }),
    rescheduleBooking: builder.mutation({
      query: (body) => ({
        url: "customer/rescheduleBooking",
        method: "POST",
        body,
      }),
      invalidatesTags: ['Orders'],
    }),
    getAllAddress: builder.query({
      query: () => ({
        url: "customer/customerAddresses",
        method: "GET",
      }),
    }),
    getCharges: builder.query({
      query: ({ lat, lng }) => ({
        url: `customer/fetchZoneAndCharges?lat=${lat}&lng=${lng}`,
        method: "GET",
      }),
    }),
    applyCoupon: builder.mutation({
      query: (body) => ({
        url: "customer/applyCoupon",
        method: "POST",
        body,
      }),
    }),
    getCustomerCredit: builder.query({
      query: () => ({ url: "customer/credit", method: "GET" }),
    }),
    // Who pays the booking payment of a card order: credit first, the card the rest.
    getCreditBookingQuote: builder.query({
      query: ({ zoneId, tipAmount = 0 }) => ({
        url: `customer/credit/booking-quote?zoneId=${encodeURIComponent(zoneId)}&tipAmount=${encodeURIComponent(tipAmount)}`,
        method: "GET",
      }),
    }),
    getPromotionOffers: builder.query({
      query: (zoneId) => ({
        url: `customer/promotions/offers?zoneId=${encodeURIComponent(zoneId)}`,
        method: "GET",
      }),
    }),
    // Recurring service: plans created when an order is booked with a frequency
    // (Weekly / Every 2 weeks / Every 4 weeks). Each new order is created automatically.
    getRecurringPlans: builder.query({
      query: () => ({ url: "customer/recurringPlans", method: "GET" }),
      providesTags: ["RecurringPlans"],
    }),
    // action: "pause" | "resume" | "cancel" (cancel = turn off for good)
    updateRecurringPlan: builder.mutation({
      // paymentType "card": a paused cash plan that can only resume on card
      query: ({ planId, action, paymentType }) => ({
        url: "customer/recurringPlan",
        method: "POST",
        body: { planId, action, ...(paymentType ? { paymentType } : {}) },
      }),
      invalidatesTags: ["RecurringPlans"],
    }),
    getAllOrders: builder.query({
      query: () => ({
        url: "customer/allBookings",
        method: "GET",
      }),
      providesTags: ['Orders'], // Tag orders for cache invalidation
    }),

    bookingDetailById: builder.query({
      query: (arg) => {
        const bookingId =
          typeof arg === "object" && arg !== null
            ? arg.bookingId ?? arg.id
            : arg;
        const timeZone =
          (typeof arg === "object" && arg !== null && arg.timeZone) ||
          (typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : "UTC");
        const params = new URLSearchParams({
          bookingId: String(bookingId),
          timeZone: String(timeZone),
        });
        return {
          url: `customer/bookingDetailsById?${params.toString()}`,
          method: "GET",
        };
      },
      providesTags: ['Orders'], // a reschedule or cancellation changes the details too
    }),
    trackOrder: builder.query({
      query: (arg) => {
        const bookingId =
          typeof arg === "object" && arg !== null
            ? arg.bookingId ?? arg.id
            : arg;
        const orderTrackId =
          typeof arg === "object" && arg !== null ? arg.orderTrackId : undefined;
        const timeZone =
          (typeof arg === "object" && arg !== null && arg.timeZone) ||
          (typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : "UTC");
        const params = new URLSearchParams({
          timeZone: String(timeZone),
        });
        if (bookingId) params.set("bookingId", String(bookingId));
        if (orderTrackId) params.set("orderTrackId", String(orderTrackId));
        return {
          url: `customer/trackOrder?${params.toString()}`,
          method: "GET",
        };
      },
    }),
    /**
     * Bootstrap live map session (Firebase custom token + RTDB path). firebaseProjectId tells
     * the backend which project to issue the custom token and databaseUrl for.
     */
    getLiveTracking: builder.query({
      query: (arg) => {
        const bookingId =
          typeof arg === "object" && arg !== null
            ? arg.bookingId ?? arg.id
            : arg;
        const params = new URLSearchParams({ firebaseProjectId });
        return {
          url: `customer/live-tracking/${bookingId}?${params.toString()}`,
          method: "GET",
        };
      },
    }),
    getOnHoldBookings: builder.query({
      query: () => ({
        url: "customer/getOnHoldBookingsForCustomer",
        method: "GET",
      }),
    }),

    getOnHoldBookingById: builder.query({
      query: (id) => ({
        url: `customer/getOnHoldBookings/${id}`,
        method: "GET",
      }),
    }),
    getOnHoldCustomerShow: builder.query({
      query: (bookingId) => ({
        url: `customer/onHoldCustomerShow?bookingId=${bookingId}`,
        method: "GET",
      }),
    }),
    updateOnHoldBooking: builder.mutation({
      query: (body) => ({
        url: `customer/updateCustomerResponseForOnHoldBooking`,
        method: "PATCH",
        body,
      }),
    }),

    createIntent: builder.mutation({
      query: (body) => ({
        url: "customer/createIntentUsingStripe",
        method: "POST",
        body,
      }),
    }),

    // Saved cards: { defaultPaymentMethodId, cards: [{ paymentMethodId, brand, last4, expMonth, expYear, isDefault, isExpired }] }
    getPaymentMethods: builder.query({
      query: () => ({ url: "customer/payment-methods", method: "GET" }),
      keepUnusedDataFor: 0,
    }),

    getCancellationPolicies: builder.query({
      query: () => ({
        url: "admin/getCancellationPolicies?isActive=1&isDefault=1&limit=1",
        method: "GET",
      }),
    }),
    getActivePolicies: builder.query({
      query: (zoneId) => ({
        url: `admin/getActivePolicies?zoneId=${zoneId}`,
        method: "GET",
      }),
    }),
    getCustomerActivePolicies: builder.query({
      query: (zoneId) => ({
        url:
          zoneId != null
            ? `customer/getActivePolicies?zoneId=${zoneId}`
            : "customer/getActivePolicies",
        method: "GET",
      }),
    }),

    getAllReasons: builder.query({
      query: () => ({
        url: "admin/getAllReasons",
        method: "GET",
      }),
    }),

    cancelBooking: builder.mutation({
      query: (body) => ({
        url: "customer/cancelBooking",
        method: "POST",
        body,
      }),
      invalidatesTags: ['Orders'], // Invalidate orders cache after cancellation
    }),

    getAddressesByPostcode: builder.query({
      query: (postcode) => ({
        url: `customer/postcode/${encodeURIComponent(postcode)}`,
        method: "GET",
      }),
    }),

    getPostcodeAutocomplete: builder.query({
      query: (q) => ({
        url: `customer/postcode/autocomplete?q=${encodeURIComponent(q)}`,
        method: "GET",
      }),
      keepUnusedDataFor: 0,
    }),

    getFAQs: builder.query({
      query: () => ({
        url: "admin/getAllFAQs",
        method: "GET",
      }),
    }),

    // Public support contact (email, phone, hours), managed in admin.
    getSupportContact: builder.query({
      query: () => ({
        url: "customer/supportContact",
        method: "GET",
      }),
    }),

    getBlogs: builder.query({
      query: () => ({
        url: "admin/getAllBlogs",
        method: "GET",
      }),
    }),

    getBlogById: builder.query({
      query: (id) => ({
        url: `admin/getBlog/${id}`,
        method: "GET",
      }),
    }),

    registerAgent: builder.mutation({
      query: (body) => ({
        url: "admin/registerAgent",
        method: "POST",
        body,
      }),
    }),

    getCountries: builder.query({
      query: () => ({
        url: "admin/getCountries",
        method: "GET",
      }),
    }),

    getCitiesByCountry: builder.query({
      query: (countryId) => ({
        url: `admin/getCities/${countryId}`,
        method: "GET",
      }),
    }),
  }),
});

export const {
  useUserLoginMutation,
  useResetPasswordMutation,
  useVerifyOTPMutation,
  useResendOTPMutation,
  useChangePasswordResetMutation,
  useRegisterUserMutation,
  useVerifyOTPRegisterMutation,
  useGetProfileQuery,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useGetAccountDeletionReasonsQuery,
  useGetServicesQuery,
  useGetServiceByIdQuery,
  useGetServiceDetailsQuery,
  useGetAddOnServicesQuery,
  useGetWebBannersQuery,
  useGetServiceWithPreferenceDetailsQuery,
  useCreateBookingMutation,
  useUploadCollectionImagesMutation,
  useRescheduleBookingMutation,
  useGetAllAddressQuery,
  useGetChargesQuery,
  useApplyCouponMutation,
  useGetPromotionOffersQuery,
  useGetCustomerCreditQuery,
  useGetCreditBookingQuoteQuery,
  useGetAllOrdersQuery,
  useGetRecurringPlansQuery,
  useUpdateRecurringPlanMutation,
  useCreateIntentMutation,
  useGetPaymentMethodsQuery,
  useBookingDetailByIdQuery,
  useTrackOrderQuery,
  useGetLiveTrackingQuery,
  useLazyGetLiveTrackingQuery,
  useGetOnHoldBookingsQuery,
  useGetOnHoldBookingByIdQuery,
  useGetOnHoldCustomerShowQuery,
  useUpdateOnHoldBookingMutation,
  useGetCancellationPoliciesQuery,
  useGetActivePoliciesQuery,
  useGetCustomerActivePoliciesQuery,
  useGetAllReasonsQuery,
  useCancelBookingMutation,
  useGetAddressesByPostcodeQuery,
  useLazyGetAddressesByPostcodeQuery,
  useGetPostcodeAutocompleteQuery,
  useLazyGetPostcodeAutocompleteQuery,
  useGetFAQsQuery,
  useGetSupportContactQuery,
  useGetBlogsQuery,
  useGetBlogByIdQuery,
  useRegisterAgentMutation,
  useGetCountriesQuery,
  useGetCitiesByCountryQuery,
} = api;
