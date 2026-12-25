"use client";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
export function ExpenseChart({ data }: { data: { name:string; amount:number }[] }) {
 return <div style={{width:"100%",height:280}}><ResponsiveContainer><BarChart data={data}><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="amount" fill="#2563eb" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></div>;
}
export function CategoryChart({ data }: { data:{name:string;amount:number;color:string}[] }) {
 return <div style={{width:"100%",height:280}}><ResponsiveContainer><PieChart><Pie data={data} dataKey="amount" nameKey="name" innerRadius={65} outerRadius={100} paddingAngle={3}>{data.map((entry,i)=><Cell key={i} fill={entry.color}/>)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>;
}
