"use client";

import { useMemo } from "react";
import { useSelector } from "react-redux";
import { useGetAddOnServicesQuery, useGetServiceDetailsQuery } from "../../src/app/store/services/api";
import { currencyFromResponse } from "../../utilities/formatPrice";
import { buildPricingModel } from "./pricingModel";
import { parseAddOns } from "../../utilities/estimateAddons";

/**
 * Live services and prices for the pricing pages. Uses the customer's
 * saved collection point when there is one, so zone pricing applies.
 */
export function usePricingData() {
  const collection = useSelector((state) => state?.cart?.orderData?.collectionData);
  const query = useGetServiceDetailsQuery({ lat: collection?.lat, lng: collection?.lng });
  const { data } = query;
  // add-ons for the estimate: without them the prices still show
  const { data: addOnData } = useGetAddOnServicesQuery({ lat: collection?.lat, lng: collection?.lng });
  const addOns = useMemo(() => parseAddOns(addOnData?.data), [addOnData]);

  const services = useMemo(
    () => buildPricingModel(data?.data?.serviceData ?? data?.serviceData),
    [data]
  );
  const currency = useMemo(() => currencyFromResponse(data), [data]);

  return {
    services,
    currency,
    addOns,
    isLoading: query.isLoading,
    // 404 means "no services" (shown as empty), not a loading error
    isError: query.isError && !data && query.error?.status !== 404,
    refetch: query.refetch,
  };
}
