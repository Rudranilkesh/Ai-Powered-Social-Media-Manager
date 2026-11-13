import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Layout from "./components/Layout";
import Accountss from "./pages/Accountss";
import Dashboard from "./pages/Dashboard";
import AiComposer from "./pages/AiComposer";
import Scheduler from "./pages/Scheduler";

export default function App() {
    return (
        <>
            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route element={<Layout />}>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/accounts" element={<Accountss />} />
                    <Route path="/scheduler" element={<Scheduler />} />
                    <Route path="/ai-composer" element={<AiComposer />} />
                </Route>
            </Routes>
        </>
    );
}
