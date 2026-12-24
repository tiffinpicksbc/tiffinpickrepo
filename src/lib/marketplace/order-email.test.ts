import { describe, expect, it } from "vitest";
import { firstDayLabel, orderConfirmedEmail, paymentReceivedEmail } from "./order-email";

const base = {
  code: "TP-1",
  kitchen: "K",
  planName: "5 meals a week",
  meals: 5,
  orderUrl: "https://tiffinpicks.ca/account/orders/x",
};

describe("paymentReceivedEmail", () => {
  it("confirms the payment, says the kitchen still has to accept, and has no receipt", () => {
    const { subject, text } = paymentReceivedEmail({ ...base, totalCents: 6249 });
    expect(subject).toBe("Order TP-1: payment received, waiting for K to accept");
    expect(text).toContain("We've received your payment of $62.49 for 5 meals a week (5 meals) from K.");
    expect(text).toContain("Waiting for K to accept the order.");
    expect(text).not.toContain("Receipt");
  });
  it("words a catering booking as a booking", () => {
    const { subject, text } = paymentReceivedEmail({
      ...base,
      planName: "Catering for 40 guests",
      meals: 1,
      totalCents: 90000,
      catering: { day: "Saturday, March 6", by: "6:00 pm" },
    });
    expect(subject).toBe("Booking TP-1: payment received, waiting for K to accept");
    expect(text).toContain("for Catering for 40 guests from K, for Saturday, March 6 by 6:00 pm.");
  });
});

describe("orderConfirmedEmail", () => {
  const confirmed = {
    ...base,
    firstDay: firstDayLabel("2027-01-04"),
    changeCutoffHours: 12,
    receipt: "Receipt for order TP-1",
  };
  it("says the kitchen accepted, the first day, the change window, and includes the receipt", () => {
    const { subject, text } = orderConfirmedEmail(confirmed);
    expect(subject).toBe("Order TP-1 confirmed: K accepted your order");
    expect(text).toContain("Your first meal is planned for Monday, January 4.");
    expect(text).toContain("up to 12 hours before");
    expect(text).toContain("Receipt for order TP-1");
  });
  it("uses the change window in force", () => {
    expect(orderConfirmedEmail({ ...confirmed, changeCutoffHours: 24 }).text).toContain(
      "up to 24 hours before",
    );
  });
  it("gives a catering booking its cancellation window", () => {
    const { subject, text } = orderConfirmedEmail({
      ...confirmed,
      catering: { by: "6:00 pm", cancelWindow: "2 days" },
    });
    expect(subject).toBe("Booking TP-1 confirmed: K accepted your booking");
    expect(text).toContain("You can cancel up to 2 days before the delivery");
  });
});
