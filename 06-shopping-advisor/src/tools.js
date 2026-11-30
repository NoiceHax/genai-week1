import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { calculateBundle, checkStock, filterProducts, searchProduct } from "./logic.js";
import { logToolCall } from "../../shared/toolLog.js";

const json = (v) => JSON.stringify(v);

export const searchProductTool = tool(
  async ({ productName }) => {
    logToolCall("search_product", { productName });
    return json(searchProduct(productName));
  },
  {
    name: "search_product",
    description: "Exact lookup of ONE product in OUR STORE by name: returns its price, category, stock and RAM. Use for questions like 'price of MacBook Air'.",
    schema: z.object({ productName: z.string().min(1).describe("Product name, e.g. 'MacBook Air'.") }),
  },
);

export const filterProductsTool = tool(
  async (input) => {
    logToolCall("filter_products", input);
    return json(filterProducts(input));
  },
  {
    name: "filter_products",
    description:
      "List products in OUR STORE by category with optional budget and RAM filters. maxPrice is inclusive (INR). " +
      "Results include stock, and out-of-stock products are included and marked inStock=false, so check that field. " +
      "Categories in the store: laptop, accessories.",
    schema: z.object({
      category: z.string().min(1).describe("Category, e.g. 'laptop' or 'accessories'."),
      maxPrice: z.number().nonnegative().optional().describe("Maximum price in INR, inclusive."),
      minRamGB: z.number().positive().optional().describe("Minimum RAM in GB, e.g. 16."),
    }),
  },
);

export const checkStockTool = tool(
  async ({ productName }) => {
    logToolCall("check_stock", { productName });
    return json(checkStock(productName));
  },
  {
    name: "check_stock",
    description: "Check whether ONE product in OUR STORE is available right now, and how many units are in stock.",
    schema: z.object({ productName: z.string().min(1).describe("Product name, e.g. 'Dell Inspiron'.") }),
  },
);

// BONUS tool.
export const calculateBundleTool = tool(
  async ({ items, budget }) => {
    logToolCall("calculate_bundle", { items, budget });
    return json(calculateBundle(items, budget));
  },
  {
    name: "calculate_bundle",
    description:
      "Exact combined price of several STORE products (with quantities) and whether it fits a budget. " +
      "Use this instead of adding prices yourself. Also reports stock problems.",
    schema: z.object({
      items: z
        .array(z.object({ productName: z.string().min(1), quantity: z.number().int().positive().optional() }))
        .min(1)
        .max(20),
      budget: z.number().nonnegative().optional().describe("Budget in INR to compare the total against."),
    }),
  },
);

export const customTools = [searchProductTool, filterProductsTool, checkStockTool, calculateBundleTool];
