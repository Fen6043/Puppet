import puppeteer from "puppeteer";
import express from "express";
import cors from "cors";
import dbroutes from "./routes/dbroutes.js"
import dotenv from "dotenv"
import cookieParser from "cookie-parser"

dotenv.config()
const app = express();
app.use(cors({ origin: "http://localhost:3000" ,credentials:true}));
app.use(express.json());
app.use(cookieParser());
const PORT = process.env.PORT || 5000;

//middleware
app.use((req,res,next)=>{   
    console.log(req.method,req.url)
    next()
})

app.get("/scrapeSCL", async (req, res) => {
    try {
    const query = req.query.searchQ || "DDR5 16GB 6000MHz CL30";
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    await page.goto("https://sclgaming.in");
    console.log(query);
    await page.type("input.e-search-input", query);
    await page.keyboard.press("Enter");
    await page.screenshot({ path: "sclgamingb.png" });
    await page.waitForSelector(".elementor-element-d85154a");
    await page.screenshot({ path: "sclgaminga.png" });

    let pageCount = 0
    let finalProducts = []
    while(pageCount<5) {
        const products = await page.evaluate(() => {
            const productElements = document.querySelectorAll(".elementor-element-d85154a");
            console.log("Product elements found:", productElements.length);
            return Array.from(productElements).map((product) => {
                const name = product.querySelector("h3 a")?.innerText || "No name found";
                const price = product.querySelector(".price ins bdi")?.innerText || product.querySelector(".price bdi")?.innerText || "No price found";
                return { name, price };
            });

            // const tempProductElement = document.querySelector(".elementor-loop-container");
            // if (tempProductElement) {
            //     console.log("Single product page detected. Extracting product details.");
            //     const name = tempProductElement.innerText || "No name found";
            //     const price = document.querySelector(".price ins bdi")?.innerText || document.querySelector(".price bdi")?.innerText || "No price found";
            //     return [{ name, price }];
            // }
            // else {
            //     const productElements = document.querySelectorAll(".woocommerce-loop-product__link");
            //     console.log("Product elements found:", productElements.length);
            //     return Array.from(productElements).map((product) => {
            //         const name = product.querySelector(".woocommerce-loop-product__title")?.innerText || "No name found";
            //         const price = product.querySelector(".price ins bdi")?.innerText || product.querySelector(".price bdi")?.innerText || "No price found";
            //         return { name, price };
            //     });
            // }
        });
        finalProducts = [...finalProducts,...products]
        // finalProducts = finalProducts.filter(product => product.name.includes(query))
        try {
            await page.click(".next")
            await page.waitForNavigation();
        } catch (error) {
            console.log("no next button found")
            break;
        }
        ++pageCount;
    }

    await browser.close();
    res.status(200).json(finalProducts);
    } 
    catch (error) {
        res.status(500).send("error scraping SCL Gaming: " + error.message);
    }
    
});

app.get("/scrapePCS",async (req,res)=>{
    try {
        const query = req.query.searchQ || "DDR5 16GB 6000MHz CL30";
        const searchURL = `https://www.pcstudio.in/?s=${encodeURIComponent(query)}&post_type=product`;
        const browser = await puppeteer.launch();
        const page = await browser.newPage();
        let pageCount = 0
        let finalProductDetails = []
        await page.goto(searchURL);
        console.log(searchURL);
        //await page.click(".dgwt-wcas-search-wrapp")
        //await page.type("input#dgwt-wcas-search-input-1", query);
        //await page.screenshot({ path: "pcsgamingc.png" });
        //await page.keyboard.press("Enter");
        await page.screenshot({ path: "pcsgamingb.png" });
        await page.waitForSelector("div.product-inner.clr");
        await page.screenshot({ path: "pcsgaminga.png" });

        // Begin scraping name & price
        while(true){
            const productDetails = await page.evaluate(()=>{
                const productElements = document.querySelectorAll("div.product-inner.clr")
                return Array.from(productElements).map((productElement)=>{
                    const name = productElement.querySelector("h2 a span").title || "no Name"
                    const price = productElement.querySelector("span.price ins").innerText || "no Price"
                    return {name,price}
                })
            })

            finalProductDetails = [...finalProductDetails,...productDetails]

            try {
                await page.click("a.next.page-numbers")
                await page.waitForNavigation()
                ++pageCount
            } catch (error) {
                console.log("no next button found")
                break;
            }
        }

        res.status(200).json(finalProductDetails)
    }
    catch(error){
        if(error.message.includes("div.product-inner.clr")){
            res.status(200).send([])
        }
        else{
            res.status(500).send("error scraping PC Studio: " + error.message)
        }    
    }
});

app.get("/scrapeAmazon",async (req,res)=>{
    try {
        const query = req.query.searchQ || "DDR5 16GB 6000MHz CL30";
        const searchURL = `https://www.amazon.in/s?k=${encodeURIComponent(query)}`;
        //for launching browser with maximized window
        //const browser = await puppeteer.launch({headless: false,defaultViewport: null,args: ['--start-maximized']});
        const browser = await puppeteer.launch();
        const page = await browser.newPage();
        let finalProductDetails = []
        let pageCount = 0
        await page.goto(searchURL);
        console.log(searchURL);
        await page.waitForSelector("div.s-main-slot.s-result-list.s-search-results.sg-row");
        await page.screenshot({ path: "amazona.png" });

        while(true){
            const productDetails = await page.evaluate(()=>{
                const productElements = document.querySelectorAll("div[data-component-type=\"s-search-result\"]")
                return Array.from(productElements).map((productElement)=>{
                    const name = productElement.querySelector("h2.a-size-medium span").innerHTML || "no Name"
                    const priceSymbol = productElement.querySelector("span.a-price-symbol")?.innerText || "no Price Symbol"
                    const price = productElement.querySelector("span.a-price-whole")?.innerText || "no Price"
                    if(price === "no Price" || priceSymbol === "no Price Symbol"){
                        return {"name":name, "price": "no Price"}
                    }
                    else{
                        const priceText = priceSymbol + price
                        return {"name":name, "price": priceText}
                    }
                })
            })

            finalProductDetails = [...finalProductDetails,...productDetails]

            try {
                await page.click("a.s-pagination-next")
                await page.waitForFunction(() => {
                    return document.querySelectorAll(
                        "div[data-component-type=\"s-search-result\"]"
                    ).length > 0;
                });
                ++pageCount
            } catch (error) {
                console.log(error.message)
                console.log("no next button found")
                break;
            }
        }
        //console.log(finalProductDetails)
        res.status(200).json(finalProductDetails)
    }
    catch(error){
        console.log(error.message)
        res.status(500).send("error scraping Amazon: " + error.message)
    }
})

app.use("/usedb",dbroutes)

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});