import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { summarizeAccounts } from "@/lib/finance/accounts";
import { computeBudgetRecommendation } from "@/lib/finance/budget-engine";
import { generateAssistantReply } from "@/lib/finance/ai-assistant";
import { buildHistoryMonths } from "@/lib/finance/history";
import { calculateDailyFoodRoutineCost } from "@/lib/finance/budget-engine";
import { getTodayLocalDate } from "@/lib/utils";
import type { Account,AllowancePeriod,AllowanceTransaction,Debt,ExpenseCategory,FinancialSettings,FoodPrice,FoodRoutineItem,Transaction,UpcomingExpense } from "@/types/database";

export async function POST(request:Request){
 try{
  const body=await request.json();
  const message=typeof body.message==="string"?body.message.trim(): "";
  if(!message||message.length>600)return NextResponse.json({error:"Please enter a question under 600 characters."},{status:400});
  const s=await createClient();const{data:{user}}=await s.auth.getUser();if(!user)return NextResponse.json({error:"Authentication required."},{status:401});
  const[accountsRes,txRes,catRes,periodRes,allowRes,settingsRes,upcomingRes,debtRes,foodRes,routineRes]=await Promise.all([
   s.from("accounts").select("*"),s.from("transactions").select("*").order("occurred_at",{ascending:false}).limit(500),
   s.from("expense_categories").select("*"),s.from("allowance_periods").select("*").eq("is_active",true).limit(1),
   s.from("allowance_transactions").select("*"),s.from("financial_settings").select("*").eq("user_id",user.id).maybeSingle(),
   s.from("upcoming_expenses").select("*").eq("status","pending"),s.from("debts").select("*").neq("status","paid"),
   s.from("food_prices").select("*"),s.from("food_routine_items").select("*"),
  ]);
  const accounts=(accountsRes.data??[])as Account[];const tx=(txRes.data??[])as Transaction[];const categories=(catRes.data??[])as ExpenseCategory[];const period=(periodRes.data?.[0]??null)as AllowancePeriod|null;const allow=(allowRes.data??[])as AllowanceTransaction[];const upcoming=(upcomingRes.data??[])as UpcomingExpense[];const debts=(debtRes.data??[])as Debt[];const food=(foodRes.data??[])as FoodPrice[];const routine=(routineRes.data??[])as FoodRoutineItem[];const settings=(settingsRes.data??{tracking_frequency:"monthly",next_allowance_date:null,meals_per_day:3,carry_forward_enabled:true,emergency_reserve:0,daily_transport_estimate:0,daily_university_estimate:0,optional_outing_ratio:.25,allow_overdraft:false,timezone:"Asia/Karachi",notify_daily_limit:true,notify_upcoming_days:3,notify_low_balance_threshold:1000,notify_shortage_warning:true,notify_budget_exceeded:true,notify_debt_reminders:true,notify_period_end:true})as FinancialSettings;
  const summary=summarizeAccounts(accounts);const today=getTodayLocalDate(settings.timezone??"Asia/Karachi");
  const budget=computeBudgetRecommendation({today,totalBalance:summary.totalBalance,availableSpendingMoney:summary.availableSpendingMoney,spendableAccountIds:accounts.filter(a=>a.is_active&&a.include_in_available&&a.account_type!=="savings").map(a=>a.id),period,allowanceTransactions:allow,transactions:tx,categories,upcomingExpenses:upcoming,debts,foodPrices:food,routineItems:routine,settings});
  const months=buildHistoryMonths(tx,allow,categories);
  const [year,month]=today.split("-").map(Number);
  const monthKey=`${year}-${String(month).padStart(2,"0")}`;
  const monthIndex=months.findIndex(m=>m.monthKey===monthKey);
  const currentMonth=monthIndex>=0?months[monthIndex]:null;
  const previousMonth=monthIndex>=0?months[monthIndex+1]??null:null;
  const currentWeek=currentMonth?.weeks.find(w=>today>=w.startDate&&today<=w.endDate)??currentMonth?.weeks[0]??null;
  const previousWeek=currentWeek&&currentMonth?currentMonth.weeks[currentMonth.weeks.indexOf(currentWeek)-1]??null:null;
  const dailyFoodRoutineCost=calculateDailyFoodRoutineCost(routine,food).totalDailyCost;
  const reply=await generateAssistantReply(message,{
   today,budget,currentMonth,previousMonth,currentWeek,previousWeek,
   accountNames:accounts.filter(a=>a.is_active).map(a=>({name:a.name,type:a.account_type,balance:Number(a.current_balance)})),
   upcomingCount:upcoming.length,dailyFoodRoutineCost,
  });
  return NextResponse.json(reply);
 }catch(error){return NextResponse.json({error:"Unable to answer right now."},{status:500});}
}
