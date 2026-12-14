const plans = [
  {name:"Essential", price:"4.99", url:"https://buy.stripe.com/test_14AeVegg96eg3RH8rf3Ru00"},
  {name:"Professional", price:"9.99", url:"https://buy.stripe.com/test_28EdRa1lf3245ZP6j73Ru01"},
  {name:"Premium", price:"24.99", url:"https://buy.stripe.com/test_9B64gA2pjdGI3RH8rf3Ru02"},
];
export default function PricingPage() {
  const enabled = process.env.KINSESO_BILLING_SANDBOX === "true";
  return <main className="mx-auto max-w-5xl p-6">
    <h1 className="text-3xl font-bold">Kinseso TrustCloud subscriptions</h1>
    <p className="my-4">Sandbox preview only. No real payments or paid feature activation.</p>
    <div className="grid gap-4 md:grid-cols-3">
      {plans.map(plan => <section key={plan.name} className="rounded-xl border p-5">
        <h2 className="text-xl font-semibold">{plan.name}</h2>
        <p className="my-3 text-2xl">£{plan.price} / month</p>
        <p>14 days free, then automatic monthly billing. Cancel before the trial ends to avoid the first charge.</p>
        {enabled ? <a className="mt-4 inline-block underline" href={plan.url}>Start test trial</a> : <p className="mt-4">Test checkout disabled</p>}
      </section>)}
    </div>
    {enabled && <a className="mt-6 inline-block underline" href="https://billing.stripe.com/p/login/test_14AeVegg96eg3RH8rf3Ru00">Manage test subscription</a>}
  </main>;
}
